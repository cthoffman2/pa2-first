using Microsoft.AspNetCore.Mvc;

namespace ServerApi.Controllers;

[ApiController]
[Route("api/health")]
public class HealthController : ControllerBase
{
    [HttpGet]
    public IActionResult Get() =>
        Ok(new { status = "ok", message = "Pet Training Booking API" });
}

