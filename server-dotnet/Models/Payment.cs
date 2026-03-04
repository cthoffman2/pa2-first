using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace ServerApi.Models;

[Table("payments")]
public class Payment
{
    [Key]
    [Column("id")]
    public int Id { get; set; }

    [Column("booking_id")]
    public int BookingId { get; set; }

    [Column("trainer_id")]
    public int TrainerId { get; set; }

    [Column("total_amount")]
    public decimal TotalAmount { get; set; }

    [Column("platform_fee")]
    public decimal PlatformFee { get; set; }

    [Column("trainer_earnings")]
    public decimal TrainerEarnings { get; set; }

    [Column("status")]
    public string Status { get; set; } = "pending"; // pending | paid | cancelled

    [Column("created_at")]
    public DateTime CreatedAt { get; set; }
}

