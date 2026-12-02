const EXAMPLES = [
  "Compare the information across all uploaded documents.",
  "Identify inconsistencies between the application form and supporting documents.",
  "Extract key dates, obligations, financial values, and missing information.",
  "Compare the financial position of the companies represented in the documents.",
  "Highlight discrepancies in names, addresses, licence details, or revenue figures.",
];

interface Props {
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
}

export function InstructionInput({ value, onChange, disabled }: Props) {
  return (
    <div className="panel">
      <h2>2. Describe the analysis you need</h2>
      <textarea
        rows={3}
        placeholder="e.g. Compare the information across all uploaded documents."
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
      />
      <div className="examples">
        {EXAMPLES.map((ex) => (
          <button key={ex} type="button" disabled={disabled} onClick={() => onChange(ex)}>
            {ex}
          </button>
        ))}
      </div>
    </div>
  );
}
