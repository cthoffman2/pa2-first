using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using ServerApi.Data;
using ServerApi.Models;

namespace ServerApi.Controllers;

[ApiController]
[Route("api/[controller]")]
public class TrainingSessionsController(AppDbContext db) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<IEnumerable<TrainingSession>>> GetAll()
    {
        var sessions = await db.TrainingSessions.AsNoTracking().ToListAsync();
        return Ok(sessions);
    }

    [HttpGet("{id:int}")]
    public async Task<ActionResult<TrainingSession>> GetById(int id)
    {
        var session = await db.TrainingSessions.AsNoTracking().FirstOrDefaultAsync(x => x.Id == id);
        return session is null ? NotFound() : Ok(session);
    }

    [HttpPost]
    public async Task<ActionResult<TrainingSession>> Create(TrainingSession input)
    {
        db.TrainingSessions.Add(input);
        await db.SaveChangesAsync();
        return CreatedAtAction(nameof(GetById), new { id = input.Id }, input);
    }

    [HttpPut("{id:int}")]
    public async Task<IActionResult> Update(int id, TrainingSession input)
    {
        if (id != input.Id) return BadRequest("Id in route and body must match.");

        var existing = await db.TrainingSessions.FirstOrDefaultAsync(x => x.Id == id);
        if (existing is null) return NotFound();

        db.Entry(existing).CurrentValues.SetValues(input);
        await db.SaveChangesAsync();

        return NoContent();
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id)
    {
        var existing = await db.TrainingSessions.FirstOrDefaultAsync(x => x.Id == id);
        if (existing is null) return NotFound();

        db.TrainingSessions.Remove(existing);
        await db.SaveChangesAsync();

        return NoContent();
    }
}

