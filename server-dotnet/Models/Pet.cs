using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace ServerApi.Models;

[Table("pets")]
public class Pet
{
    [Key]
    [Column("id")]
    public int Id { get; set; }

    [Required]
    [Column("owner_id")]
    public int OwnerId { get; set; }

    [Required]
    [Column("name")]
    public string Name { get; set; } = string.Empty;

    [Required]
    [Column("species")]
    public string Species { get; set; } = string.Empty;

    [Required]
    [Column("breed")]
    public string Breed { get; set; } = string.Empty;

    [Column("age")]
    public int? Age { get; set; }

    [Column("notes")]
    public string? Notes { get; set; }

    [Column("is_neutered")]
    public bool IsNeutered { get; set; }

    [Column("is_spayed")]
    public bool IsSpayed { get; set; }

    [Column("animal_type")]
    public string? AnimalType { get; set; }

    [Column("is_vaccinated")]
    public bool IsVaccinated { get; set; }

    [Column("created_at")]
    public DateTime CreatedAt { get; set; }
}

