import { useRef } from "react";

interface Props {
  files: File[];
  onChange: (files: File[]) => void;
  disabled: boolean;
}

const ACCEPTED = ".pdf,.txt,.csv";

export function UploadPanel({ files, onChange, disabled }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);

  function handleFileListChange(e: React.ChangeEvent<HTMLInputElement>) {
    const incoming = Array.from(e.target.files ?? []);
    onChange([...files, ...incoming]);
    if (inputRef.current) inputRef.current.value = "";
  }

  function removeFile(index: number) {
    onChange(files.filter((_, i) => i !== index));
  }

  return (
    <div className="panel">
      <h2>1. Upload documents</h2>
      <p className="hint">Supported formats: PDF, TXT, CSV. You can upload multiple files.</p>
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPTED}
        multiple
        disabled={disabled}
        onChange={handleFileListChange}
      />
      {files.length > 0 && (
        <ul className="file-list">
          {files.map((file, idx) => (
            <li key={`${file.name}-${idx}`}>
              <span>{file.name}</span>
              <span className="file-size">{(file.size / 1024).toFixed(1)} KB</span>
              <button type="button" disabled={disabled} onClick={() => removeFile(idx)}>
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
