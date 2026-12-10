export const PRESETS = [
  { label: "Compare all", text: "Compare information across all documents" },
  {
    label: "Inconsistencies",
    text: "Identify inconsistencies between the application form and supporting documents",
  },
  {
    label: "Dates & obligations",
    text: "Extract key dates, obligations, financial values and missing information",
  },
  { label: "Financial position", text: "Compare the financial position of the companies" },
  {
    label: "Names, addresses & licences",
    text: "Highlight discrepancies in names, addresses, licence details or revenue figures",
  },
] as const;
