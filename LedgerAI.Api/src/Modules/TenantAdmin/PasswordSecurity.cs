using System.Security.Cryptography;

namespace LedgerAI.Api.Modules.TenantAdmin;

internal static class PasswordSecurity
{
    private const int Iterations = 100_000;
    private const int SaltSize = 16;
    private const int HashSize = 32;

    public static string? ValidateNewPassword(string? password)
    {
        if (string.IsNullOrWhiteSpace(password))
            return "A new password is required.";
        if (password.Length < 12)
            return "Password must be at least 12 characters long.";
        if (!password.Any(char.IsUpper))
            return "Password must include an uppercase letter.";
        if (!password.Any(char.IsLower))
            return "Password must include a lowercase letter.";
        if (!password.Any(char.IsDigit))
            return "Password must include a number.";
        if (!password.Any(character => !char.IsLetterOrDigit(character)))
            return "Password must include a special character.";

        return null;
    }

    public static string Hash(string plainText)
    {
        var salt = RandomNumberGenerator.GetBytes(SaltSize);
        var hash = Rfc2898DeriveBytes.Pbkdf2(
            plainText,
            salt,
            Iterations,
            HashAlgorithmName.SHA256,
            HashSize);
        return $"{Convert.ToBase64String(salt)}:{Convert.ToBase64String(hash)}";
    }

    public static bool Verify(string plainText, string? storedHash)
    {
        if (string.IsNullOrWhiteSpace(plainText) || string.IsNullOrWhiteSpace(storedHash))
            return false;

        var parts = storedHash.Split(':', 2);
        if (parts.Length != 2)
            return false;

        try
        {
            var salt = Convert.FromBase64String(parts[0]);
            var expectedHash = Convert.FromBase64String(parts[1]);
            var actualHash = Rfc2898DeriveBytes.Pbkdf2(
                plainText,
                salt,
                Iterations,
                HashAlgorithmName.SHA256,
                expectedHash.Length);

            return CryptographicOperations.FixedTimeEquals(actualHash, expectedHash);
        }
        catch (Exception ex) when (ex is FormatException or CryptographicException or ArgumentException)
        {
            return false;
        }
    }
}
