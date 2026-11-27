using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using ProductShopping.Application.Contracts;
using ProductShopping.Application.Contracts.Logging;
using ProductShopping.Application.DTOs.Payment;
using ProductShopping.Application.Features.Order.Queries.GetOrderDetails;
using ProductShopping.Identity.Constants;
using Stripe;
using Stripe.Checkout;

namespace ProductShopping.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public class PaymentsController(IPaymentsService paymentsService,
    IMailService mailService, IConfiguration config, IAppLogger<PaymentsController> logger) : ControllerBase
{
    /// <summary>
    /// Anonymous webhook endpoint which is beeing called after successful payment. Changes Order Status to Payed. This shouldn't be called manually.
    /// </summary>
    /// <returns></returns>
    [HttpPost("stripe/webhook")]
    [AllowAnonymous]
    public async Task<IActionResult> StripeWebhook()
    {
        long? bodyPositionBeforeRead = Request.Body.CanSeek
        ? Request.Body.Position
        : null;

        var json = await new StreamReader(HttpContext.Request.Body).ReadToEndAsync();
        var signature = Request.Headers["Stripe-Signature"];

        logger.LogInformation(
            "Stripe webhook: BodyLength={BodyLength}, " +
            "BodyPositionBeforeRead={BodyPositionBeforeRead}, " +
            "SignatureHeaderCount={SignatureHeaderCount}, " +
            "HasTimestamp={HasTimestamp}, HasV1={HasV1}",
            json.Length,
            bodyPositionBeforeRead,
            Request.Headers["Stripe-Signature"].Count,
            signature.Contains("t="),
            signature.Contains("v1=")
        );

        logger.LogInformation("Stripe Webhook callback");

        var raw = Request.Headers["Stripe-Signature"].ToString();

        logger.LogInformation(
            "SigShape: Length={Length}, First2={First2}, Commas={Commas}, StartsWithT={StartsWithT}",
            raw.Length,
            raw.Length >= 2 ? raw[..2] : raw,
            raw.Count(c => c == ','),
            raw.StartsWith("t=", StringComparison.Ordinal)
        );

        logger.LogInformation(
            "Headers: {Names}",
            string.Join(", ", Request.Headers.Keys)
        );

        try
        {
            var stripeEvent = EventUtility.ConstructEvent(
                json,
                signature,
                config["Stripe:WebhookKey"],
                throwOnApiVersionMismatch: false
            );

            switch (stripeEvent.Type)
            {
                case "checkout.session.completed":
                    {
                        var session = stripeEvent.Data.Object as Session;

                        int orderId;
                        int.TryParse(session.ClientReferenceId, out orderId);

                        session.Metadata.TryGetValue("userEmail", out var userEmail);
                        session.Metadata.TryGetValue("userId", out var userId);

                        logger.LogInformation($"StripeWebhook, session.userEmail: {userEmail}");

                        await paymentsService.SetOrderPayed(userId, orderId);

                        logger.LogInformation($"Payment Successfull! ID: {session.Id}, Price: {session.AmountTotal / 100m}, Email: {session.CustomerDetails.Email}");

                        await mailService.TrySendPaymentConfirmation(orderId, userEmail, userId);

                        break;
                    }

                case "checkout.session.expired":
                    {
                        var expired = stripeEvent.Data.Object as Session;
                        logger.LogInformation($"Session Expired: {expired.Id}");

                        break;
                    }

                default:
                    {
                        logger.LogInformation($"Unhandled: {stripeEvent.Type}");

                        break;
                    }
            }

            return Ok();
        }
        catch (StripeException e)
        {
            logger.LogInformation($"Stripe Error: {e.Message}");

            return BadRequest(e.Message);
        }
    }

    /// <summary>
    /// Anonymous redirection endpoint after successfull payment that is displaying Success info.
    /// </summary>
    /// <param name="session_id"></param>
    /// <returns></returns>
    [HttpGet("success")]
    public async Task<IActionResult> Success([FromQuery] string session_id)
    {
        if (string.IsNullOrEmpty(session_id))
            return BadRequest("No session_id");

        try
        {
            var service = new SessionService();
            var session = await service.GetAsync(session_id);

            return Ok(new
            {
                success = true,
                sessionId = session.Id,
                status = session.Status,
                paymentStatus = session.PaymentStatus,
                amount = session.AmountTotal!.Value / 100m,
                currency = session.Currency,
                orderId = session.Metadata.TryGetValue("orderId", out var orderId) ? orderId : null
            });
        }
        catch (Exception ex)
        {
            logger.LogInformation($"Error: {ex.Message}");

            return StatusCode(500, "Redirection Error");
        }
    }

    [HttpPost("session")]
    [Authorize(Roles = RoleNames.User)]
    public async Task<ActionResult<OrderDto>> CreateSession( [FromBody] PaymentRequestDto request, CancellationToken cancellationToken)
    {
        if (request is null)
        {
            return BadRequest("Request body is required.");
        }

        var result = await paymentsService.CreatePaymentSessionAsync(request);
        return Ok(result);
    }
}
