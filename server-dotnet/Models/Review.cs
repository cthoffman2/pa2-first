using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace ServerApi.Models;

[Table("reviews")]
public class Review
{
    [Key]
    [Column("id")]
    public int Id { get; set; }

    [Column("trainer_id")]
    public int TrainerId { get; set; }

    [Column("pet_owner_id")]
    public int PetOwnerId { get; set; }

    [Column("booking_id")]
    public int BookingId { get; set; }

    [Required]
    [Range(1, 5)]
    [Column("rating")]
    public int Rating { get; set; }

    [Column("review_text")]
    public string? ReviewText { get; set; }

    [Column("is_flagged")]
    public bool IsFlagged { get; set; }

    [Column("created_at")]
    public DateTime CreatedAt { get; set; }
}

