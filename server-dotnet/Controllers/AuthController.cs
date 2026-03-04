using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using BCrypt.Net;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;
using ServerApi.Data;
using ServerApi.Models;

namespace ServerApi.Controllers;

public record JwtOptions(string Key, string Issuer, string Audience, int ExpiresInDays);

public class RegisterRequest
{
    public string Email { get; set; } = string.Empty;
    public string Password { get; set; } = string.Empty;
    public string Role { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string? Phone { get; set; }
    public string? Address { get; set; }
    public string? Bio { get; set; }
    public string? Specialties { get; set; }
    public decimal? HourlyRate { get; set; }
}

public class LoginRequest
{
    public string Email { get; set; } = string.Empty;
    public string Password { get; set; } = string.Empty;
}

[ApiController]
[Route("api/auth")]
public class AuthController(AppDbContext db, IConfiguration config) : ControllerBase
{
    private JwtOptions GetJwtOptions()
    {
        var section = config.GetSection("Jwt");
        return new JwtOptions(
            section.GetValue<string>("Key") ?? throw new InvalidOperationException("Jwt:Key missing"),
            section.GetValue<string>("Issuer") ?? "PetTrainingApi",
            section.GetValue<string>("Audience") ?? "PetTrainingApi",
            section.GetValue<int?>("ExpiresInDays") ?? 7
        );
    }

    private string GenerateToken(User user)
    {
        var opts = GetJwtOptions();
        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(opts.Key));
        var creds = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);

        var claims = new[]
        {
            new Claim(JwtRegisteredClaimNames.Sub, user.Id.ToString()),
            new Claim(JwtRegisteredClaimNames.Email, user.Email),
            new Claim(ClaimTypes.Role, user.Role),
            new Claim("role", user.Role),
        };

        var token = new JwtSecurityToken(
            issuer: opts.Issuer,
            audience: opts.Audience,
            claims: claims,
            expires: DateTime.UtcNow.AddDays(opts.ExpiresInDays),
            signingCredentials: creds
        );

        return new JwtSecurityTokenHandler().WriteToken(token);
    }

    [HttpPost("register")]
    [AllowAnonymous]
    public async Task<IActionResult> Register([FromBody] RegisterRequest req)
    {
        if (!new[] { "trainer", "pet_owner" }.Contains(req.Role))
            return BadRequest(new { error = "Invalid role" });

        var existing = await db.Users.FirstOrDefaultAsync(u => u.Email == req.Email);
        if (existing != null)
            return BadRequest(new { error = "Email already registered" });

        var passwordHash = BCrypt.Net.BCrypt.HashPassword(req.Password);
        var user = new User
        {
            Email = req.Email,
            PasswordHash = passwordHash,
            Role = req.Role,
            Name = req.Name,
            Phone = req.Phone,
            Address = req.Address,
            Bio = req.Role == "trainer" ? req.Bio : null,
            Specialties = req.Role == "trainer" ? req.Specialties : null,
            HourlyRate = req.Role == "trainer" ? req.HourlyRate : null,
            CreatedAt = DateTime.UtcNow
        };

        db.Users.Add(user);
        await db.SaveChangesAsync();

        var token = GenerateToken(user);

        return Created(string.Empty, new
        {
            token,
            user = new
            {
                id = user.Id,
                email = user.Email,
                role = user.Role,
                name = user.Name,
                phone = user.Phone,
                address = user.Address,
                bio = user.Bio,
                specialties = user.Specialties,
                hourly_rate = user.HourlyRate
            }
        });
    }

    [HttpPost("login")]
    [AllowAnonymous]
    public async Task<IActionResult> Login([FromBody] LoginRequest? req)
    {
        if (req == null || string.IsNullOrWhiteSpace(req.Email))
            return BadRequest(new { error = "Email and password required" });

        try
        {
            var user = await db.Users.FirstOrDefaultAsync(u => u.Email == req.Email);
            if (user == null)
                return Unauthorized(new { error = "Invalid credentials" });

            if (string.IsNullOrEmpty(user.PasswordHash))
                return Unauthorized(new { error = "Invalid credentials" });

            var valid = BCrypt.Net.BCrypt.Verify(req.Password ?? "", user.PasswordHash);
            if (!valid)
                return Unauthorized(new { error = "Invalid credentials" });

            var token = GenerateToken(user);

            return Ok(new
            {
                token,
                user = new
                {
                    id = user.Id,
                    email = user.Email,
                    role = user.Role,
                    name = user.Name,
                    phone = user.Phone,
                    address = user.Address,
                    bio = user.Bio,
                    specialties = user.Specialties,
                    hourly_rate = user.HourlyRate
                }
            });
        }
        catch (Exception ex)
        {
            // In Development, surface the real error so we can fix it
            var msg = HttpContext.RequestServices.GetService<IWebHostEnvironment>()?.IsDevelopment() == true
                ? ex.Message
                : "Login failed";
            return StatusCode(500, new { error = msg });
        }
    }

    [HttpGet("me")]
    [Authorize]
    public async Task<IActionResult> Me()
    {
        var userIdStr = User.FindFirstValue(JwtRegisteredClaimNames.Sub) ?? User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (!int.TryParse(userIdStr, out var userId))
            return Unauthorized();

        var user = await db.Users
            .AsNoTracking()
            .Select(u => new
            {
                u.Id,
                u.Email,
                u.Role,
                u.Name,
                u.Phone,
                u.Address,
                u.Bio,
                u.Specialties,
                hourly_rate = u.HourlyRate,
                u.CreatedAt
            })
            .FirstOrDefaultAsync(u => u.Id == userId);

        if (user == null)
            return NotFound(new { error = "User not found" });

        return Ok(user);
    }

    [HttpPatch("profile")]
    [Authorize]
    public async Task<IActionResult> UpdateProfile([FromBody] RegisterRequest req)
    {
        var userIdStr = User.FindFirstValue(JwtRegisteredClaimNames.Sub) ?? User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (!int.TryParse(userIdStr, out var userId))
            return Unauthorized();

        var user = await db.Users.FirstOrDefaultAsync(u => u.Id == userId);
        if (user == null)
            return NotFound(new { error = "User not found" });

        user.Name = req.Name ?? user.Name;
        user.Phone = req.Phone ?? user.Phone;
        user.Address = req.Address ?? user.Address;

        if (user.Role == "trainer")
        {
            user.Bio = req.Bio ?? user.Bio;
            user.Specialties = req.Specialties ?? user.Specialties;
            user.HourlyRate = req.HourlyRate ?? user.HourlyRate;
        }

        await db.SaveChangesAsync();

        return Ok(new
        {
            id = user.Id,
            email = user.Email,
            role = user.Role,
            name = user.Name,
            phone = user.Phone,
            address = user.Address,
            bio = user.Bio,
            specialties = user.Specialties,
            hourly_rate = user.HourlyRate
        });
    }
}

