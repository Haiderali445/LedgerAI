namespace LedgerAI.Api.Data.Dtos.Users;

public class UpdateUserDto
{
    public string UserCode { get; set; } = string.Empty;
    public string FullName { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string Role { get; set; } = "Operator";
    public string? Password { get; set; }
    public bool IsActive { get; set; } = true;
}
