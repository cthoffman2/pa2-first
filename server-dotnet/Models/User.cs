using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace ServerApi.Models;

[Table("users")]
public class User
{
    [Key]
    [Column("id")]
    public int Id { get; set; }

    [Required]
    [Column("email")]
    public string Email { get; set; } = string.Empty;

    [Required]
    [Column("password")]
    public string PasswordHash { get; set; } = string.Empty;

    [Required]
    [Column("role")]
    public string Role { get; set; } = "pet_owner"; // admin | trainer | pet_owner

    [Required]
    [Column("name")]
    public string Name { get; set; } = string.Empty;

    [Column("phone")]
    public string? Phone { get; set; }

    [Column("address")]
    public string? Address { get; set; }

    [Column("bio")]
    public string? Bio { get; set; }

    [Column("specialties")]
    public string? Specialties { get; set; }

    [Column("hourly_rate")]
    public decimal? HourlyRate { get; set; }

    [Column("created_at")]
    public DateTime CreatedAt { get; set; }
}

