using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ServerApi.Data;
using ServerApi.Models;

namespace ServerApi.Controllers;

[ApiController]
[Route("api/pets")]
[Authorize]
public class PetsController(AppDbContext db) : ControllerBase
{
    private int GetUserId()
    {
        var userIdStr = User.FindFirstValue(JwtRegisteredClaimNames.Sub) ??
                        User.FindFirstValue(ClaimTypes.NameIdentifier);
        return int.TryParse(userIdStr, out var id) ? id : 0;
    }

    private string GetUserRole()
    {
        return User.FindFirstValue(ClaimTypes.Role) ??
               User.FindFirstValue("role") ??
               string.Empty;
    }

    [HttpGet]
    public async Task<IActionResult> GetPets()
    {
        var userId = GetUserId();
        var role = GetUserRole();

        if (role == "pet_owner")
        {
            var pets = await db.Pets
                .Where(p => p.OwnerId == userId)
                .ToListAsync();
            return Ok(pets);
        }
        else
        {
            // Admin & trainers see all pets with owner info
            var pets = await db.Pets
                .Join(db.Users,
                      p => p.OwnerId,
                      u => u.Id,
                      (p, u) => new
                      {
                          p.Id,
                          p.OwnerId,
                          p.Name,
                          p.Species,
                          p.Breed,
                          p.Age,
                          p.Notes,
                          p.IsNeutered,
                          p.IsSpayed,
                          p.AnimalType,
                          p.CreatedAt,
                          owner_name = u.Name,
                          owner_email = u.Email
                      })
                .ToListAsync();
            return Ok(pets);
        }
    }

    [HttpGet("{id:int}")]
    public async Task<IActionResult> GetPet(int id)
    {
        var pet = await db.Pets.FirstOrDefaultAsync(p => p.Id == id);
        if (pet == null) return NotFound(new { error = "Pet not found" });

        var userId = GetUserId();
        var role = GetUserRole();

        if (role == "pet_owner" && pet.OwnerId != userId)
        {
            return StatusCode(403, new { error = "Access denied" });
        }

        return Ok(pet);
    }

    public class PetCreateUpdateDto
    {
        public string Name { get; set; } = string.Empty;
        public string? Animal_Type { get; set; }
        public string? Species { get; set; }
        public string Breed { get; set; } = string.Empty;
        public int? Age { get; set; }
        public string? Notes { get; set; }
        public bool Is_Neutered { get; set; }
        public bool Is_Spayed { get; set; }
        public int? Owner_Id { get; set; }
        public bool Is_Vaccinated { get; set; }
    }

    [HttpPost]
    public async Task<IActionResult> CreatePet([FromBody] PetCreateUpdateDto dto)
    {
        if (string.IsNullOrWhiteSpace(dto.Name))
            return BadRequest(new { error = "Name is required" });
        if (string.IsNullOrWhiteSpace(dto.Breed))
            return BadRequest(new { error = "Breed is required" });
        if (!dto.Is_Vaccinated)
            return BadRequest(new { error = "Vaccination confirmation is required" });

        var userId = GetUserId();
        var role = GetUserRole();

        var ownerId = role == "pet_owner" ? userId : dto.Owner_Id;
        if (ownerId is null or <= 0)
            return BadRequest(new { error = "Owner ID required" });

        var animalType = (dto.Animal_Type ?? dto.Species ?? "other").Trim().ToLowerInvariant();
        var species = dto.Species ?? animalType;

        var pet = new Pet
        {
            OwnerId = ownerId.Value,
            Name = dto.Name.Trim(),
            Species = species,
            Breed = dto.Breed.Trim(),
            Age = dto.Age,
            Notes = string.IsNullOrWhiteSpace(dto.Notes) ? null : dto.Notes,
            IsNeutered = dto.Is_Neutered,
            IsSpayed = dto.Is_Spayed,
            AnimalType = animalType,
            IsVaccinated = dto.Is_Vaccinated,
            CreatedAt = DateTime.UtcNow
        };

        db.Pets.Add(pet);
        await db.SaveChangesAsync();

        return StatusCode(201, pet);
    }

    [HttpPut("{id:int}")]
    public async Task<IActionResult> UpdatePet(int id, [FromBody] PetCreateUpdateDto dto)
    {
        var pet = await db.Pets.FirstOrDefaultAsync(p => p.Id == id);
        if (pet == null) return NotFound(new { error = "Pet not found" });

        var userId = GetUserId();
        var role = GetUserRole();

        if (role == "pet_owner" && pet.OwnerId != userId)
        {
            return StatusCode(403, new { error = "Access denied" });
        }

        // Vaccination confirmation is required; pet must end up vaccinated.
        // If pet is not yet flagged vaccinated and request does not confirm it, reject.
        if (!pet.IsVaccinated && !dto.Is_Vaccinated)
            return BadRequest(new { error = "Vaccination confirmation is required" });

        if (!string.IsNullOrWhiteSpace(dto.Name))
            pet.Name = dto.Name.Trim();

        var animalType = (dto.Animal_Type ?? dto.Species ?? pet.AnimalType ?? pet.Species ?? "other")
            .Trim()
            .ToLowerInvariant();

        var species = dto.Species ?? pet.Species ?? animalType;
        pet.Species = species;

        if (!string.IsNullOrWhiteSpace(dto.Breed))
            pet.Breed = dto.Breed.Trim();

        pet.Age = dto.Age ?? pet.Age;
        pet.Notes = dto.Notes ?? pet.Notes;
        pet.IsNeutered = dto.Is_Neutered || pet.IsNeutered;
        pet.IsSpayed = dto.Is_Spayed || pet.IsSpayed;
        if (dto.Is_Vaccinated)
            pet.IsVaccinated = true;
        pet.AnimalType = animalType;

        await db.SaveChangesAsync();

        return Ok(pet);
    }

    [HttpDelete("{id:int}")]
    [Authorize(Roles = "admin,pet_owner")]
    public async Task<IActionResult> DeletePet(int id)
    {
        var pet = await db.Pets.FirstOrDefaultAsync(p => p.Id == id);
        if (pet == null) return NotFound(new { error = "Pet not found" });

        var userId = GetUserId();
        var role = GetUserRole();

        if (role == "pet_owner" && pet.OwnerId != userId)
        {
            return StatusCode(403, new { error = "Access denied" });
        }

        db.Pets.Remove(pet);
        await db.SaveChangesAsync();

        return Ok(new { message = "Pet deleted successfully" });
    }
}

