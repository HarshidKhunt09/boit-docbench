"""Generate synthetic test documents for the BOIT DocBench exercise.
All people, companies, numbers and IDs are fictional."""
import os, sys

OUT = sys.argv[1]
V = os.path.join(OUT, "valid")
I = os.path.join(OUT, "invalid")


def esc(s):
    return s.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")


def make_pdf(path, pages):
    """pages: list of list-of-lines. Minimal valid PDF, Helvetica, text layer."""
    objs = []
    objs.append(b"<< /Type /Catalog /Pages 2 0 R >>")
    n = len(pages)
    page_ids = [4 + i * 2 for i in range(n)]
    kids = " ".join(f"{p} 0 R" for p in page_ids)
    objs.append(f"<< /Type /Pages /Kids [{kids}] /Count {n} >>".encode())
    objs.append(b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>")
    for i, lines in enumerate(pages):
        content_id = page_ids[i] + 1
        objs.append(
            f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] "
            f"/Resources << /Font << /F1 3 0 R >> >> /Contents {content_id} 0 R >>".encode()
        )
        stream = "BT /F1 11 Tf 56 750 Td 15 TL\n"
        for ln in lines:
            if ln.startswith("# "):
                stream += f"/F1 15 Tf ({esc(ln[2:])}) Tj T* /F1 11 Tf\n"
            else:
                stream += f"({esc(ln)}) Tj T*\n"
        stream += "ET"
        data = stream.encode("latin-1")
        objs.append(b"<< /Length %d >>\nstream\n" % len(data) + data + b"\nendstream")
    out = b"%PDF-1.4\n"
    offsets = []
    for idx, o in enumerate(objs, 1):
        offsets.append(len(out))
        out += f"{idx} 0 obj\n".encode() + o + b"\nendobj\n"
    xref = len(out)
    out += f"xref\n0 {len(objs)+1}\n0000000000 65535 f \n".encode()
    for off in offsets:
        out += f"{off:010d} 00000 n \n".encode()
    out += f"trailer\n<< /Size {len(objs)+1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n".encode()
    with open(path, "wb") as f:
        f.write(out)


def write(path, text):
    with open(path, "w") as f:
        f.write(text)


# ---------- VALID: case NWB-2026-118 (Northwind Bakery loan) ----------
make_pdf(os.path.join(V, "01-loan-application-form.pdf"), [
    [
        "# Business Loan Application - Form BL-7",
        "Application reference: NWB-2026-118",
        "Application date: 04 November 2026",
        "",
        "SECTION A - APPLICANT",
        "Applicant name: Priya Raman",
        "Role: Managing Director",
        "Date of birth: 12 June 1986",
        "Contact email: priya.raman@northwind-bakery.example",
        "",
        "SECTION B - BUSINESS",
        "Registered company name: Northwind Bakery Pvt Ltd",
        "Company registration no: NWB-77341",
        "Registered address: 14 Lakeview Road, Pune 411001",
        "Trade licence no: TL-2024-55812",
        "Years in operation: 6",
        "Number of employees: 42",
    ],
    [
        "SECTION C - FINANCIALS (as declared by applicant)",
        "Annual revenue FY2025-26: INR 2,40,00,000",
        "Net profit FY2025-26: INR 31,50,000",
        "Existing loans outstanding: None",
        "",
        "SECTION D - LOAN REQUEST",
        "Loan amount requested: INR 50,00,000",
        "Purpose: Second production unit and ovens",
        "Tenure requested: 60 months",
        "Collateral offered: Plant and machinery",
        "",
        "SECTION E - DECLARATION",
        "I confirm the information above is true and complete.",
        "Signature: ____________  (not signed)",
        "Attachments listed: trade licence, financial statements,",
        "bank statement, GST certificate",
    ],
])

write(os.path.join(V, "02-trade-licence.txt"), """MUNICIPAL CORPORATION OF PUNE - TRADE LICENCE (SYNTHETIC SAMPLE)

Licence number : TL-2024-55821
Licence holder : Priya R. Raman
Business name  : Northwind Bakery Pvt Ltd
Business type  : Food manufacturing - bakery
Premises       : 14 Lake View Rd, Pune 411002
Issued on      : 01 April 2024
Valid until    : 31 March 2026
Status         : Active at time of issue

Conditions:
1. Licence must be renewed before the expiry date.
2. Fire safety certificate must be displayed on premises.
3. Any change of address must be reported within 30 days.
""")

write(os.path.join(V, "03-financial-statements.csv"), """company,fiscal_year,metric,value_inr,source
Northwind Bakery Pvt Ltd,FY2024-25,revenue,17500000,audited
Northwind Bakery Pvt Ltd,FY2024-25,net_profit,2100000,audited
Northwind Bakery Pvt Ltd,FY2024-25,total_debt,1200000,audited
Northwind Bakery Pvt Ltd,FY2025-26,revenue,19200000,audited
Northwind Bakery Pvt Ltd,FY2025-26,net_profit,2450000,audited
Northwind Bakery Pvt Ltd,FY2025-26,total_debt,1850000,audited
Northwind Bakery Pvt Ltd,FY2025-26,cash_and_equivalents,3100000,audited
Northwind Bakery Pvt Ltd,FY2025-26,employees,38,management
""")

make_pdf(os.path.join(V, "_bank-statement-source.pdf"), [[
    "# Harbourline Bank - Account Statement (SYNTHETIC)",
    "Account holder: Northwind Bakeries Pvt Ltd",
    "Account no: XXXX-XXXX-4471",
    "Period: 01 Aug 2026 - 31 Oct 2026",
    "",
    "Opening balance: INR 28,40,000",
    "Total credits: INR 46,10,000",
    "Total debits: INR 49,30,000",
    "Closing balance: INR 25,20,000",
    "Average monthly balance: INR 26,75,000",
    "",
    "Notable debit: 15 Sep 2026  EMI - Kestrel Finance  INR 1,10,000",
    "Notable debit: 15 Oct 2026  EMI - Kestrel Finance  INR 1,10,000",
    "Cheque returns in period: 1",
]])

# Second company, for "compare financial position" instruction
write(os.path.join(V, "05-competitor-financials.csv"), """company,fiscal_year,metric,value_inr,source
Harbor Lane Foods Ltd,FY2025-26,revenue,26800000,audited
Harbor Lane Foods Ltd,FY2025-26,net_profit,1900000,audited
Harbor Lane Foods Ltd,FY2025-26,total_debt,9400000,audited
Harbor Lane Foods Ltd,FY2025-26,cash_and_equivalents,1200000,audited
Harbor Lane Foods Ltd,FY2025-26,employees,61,management
""")

write(os.path.join(V, "06-kyc-note.md"), """# KYC verification note (synthetic)

- Customer: Priya Raman, Managing Director, Northwind Bakery Pvt Ltd
- ID document checked: Passport (number withheld in sample)
- Residential address: 22 Hillside Colony, Pune 411007
- Verified by: Ops analyst A. Mehta on 06 November 2026
- Outstanding item: GST certificate not yet received
""")

# Large file for chunking test (~600 KB, important clause buried deep)
para = ("Clause {n}. The borrower shall maintain books of account in accordance with "
        "applicable accounting standards and shall furnish quarterly statements to the lender "
        "within forty-five days of the end of each quarter. ")
body = "MASTER LENDING POLICY (SYNTHETIC, LONG DOCUMENT FOR CHUNKING TEST)\n\n"
for n in range(1, 2601):
    body += para.format(n=n) + "\n"
    if n == 2350:
        body += ("Clause 2350-A. Maximum unsecured exposure to a single bakery or food "
                 "manufacturing borrower is INR 40,00,000.\n")
write(os.path.join(V, "07-large-lending-policy.txt"), body)

# ---------- INVALID ----------
open(os.path.join(I, "empty-file.pdf"), "wb").close()
write(os.path.join(I, "fake-pdf-actually-text.pdf"), "This is plain text pretending to be a PDF.\n")
with open(os.path.join(V, "01-loan-application-form.pdf"), "rb") as f:
    data = f.read()
with open(os.path.join(I, "corrupted-truncated.pdf"), "wb") as f:
    f.write(data[: len(data) // 3])
with open(os.path.join(I, "unsupported-archive.zip"), "wb") as f:
    f.write(b"PK\x03\x04" + b"\x00" * 60)
with open(os.path.join(I, "binary-renamed.txt"), "wb") as f:
    f.write(bytes(range(256)) * 20)
write(os.path.join(I, "malformed.csv"), 'company,metric,value\n"Northwind,revenue,192\nbroken"row,,,,,\n')
with open(os.path.join(I, "too-large-25mb.txt"), "w") as f:
    f.write(("x" * 1023 + "\n") * (25 * 1024))
write(os.path.join(I, "..%2F..%2Fetc%2Fpasswd.txt"), "Path traversal filename test. Content is harmless.\n")
print("ok")
