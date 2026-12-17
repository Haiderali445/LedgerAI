using LedgerAI.Api.Core.Enums;

namespace LedgerAI.Api.Data.Dtos.Accounts;
 
public class AccountDto
{
    public Guid Id { get; set; }
    public string AccountCode { get; set; } = string.Empty;
    public AccountType AccountType { get; set; }
    public string? SubCategory { get; set; }
    public string Name { get; set; } = string.Empty;
    public string? CnicNo { get; set; }
    public string? PhoneNo { get; set; }
    public string? MobileNo { get; set; }
    public string? WhatsAppWamidRef { get; set; }
    public string? Email { get; set; }
    public string? NtnNo { get; set; }
    public string? StrnNo { get; set; }
    public string? IbanNo { get; set; }
    public string? BankAccountNo { get; set; }
    public string? ContactPerson { get; set; }
    public string? CpContactNo { get; set; }
    public string? Address { get; set; }
    public string? BusinessAddress { get; set; }
    public string? Remarks { get; set; }
    public string MetadataJson { get; set; } = "{}";
    public decimal CurrentBalance { get; set; }
    public decimal CreditLimit { get; set; }
    public RiskTier RiskTier { get; set; }
    public bool IsActive { get; set; }
}
