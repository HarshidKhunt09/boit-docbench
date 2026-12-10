export const PRESETS = [
  { label: "Compare all documents", text: "Compare information across all documents" },
  {
    label: "Application vs supporting docs",
    text: "Identify inconsistencies between the application form and supporting documents",
  },
  {
    label: "Dates, obligations & values",
    text: "Extract key dates, obligations, financial values and missing information",
  },
  { label: "Compare company financials", text: "Compare the financial position of the companies" },
  {
    label: "Names, addresses, licences, revenue",
    text: "Highlight discrepancies in names, addresses, licence details or revenue figures",
  },
] as const;
