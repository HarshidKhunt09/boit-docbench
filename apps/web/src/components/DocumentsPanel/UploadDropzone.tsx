import { useRef, useState, type DragEvent } from "react";
import { Plus } from "lucide-react";

export const ACCEPT = ".pdf,.txt,.md,.csv,.png,.jpg,.jpeg";

export function UploadDropzone({ onFiles, limitsText }: { onFiles: (files: File[]) => void; limitsText: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const depth = useRef(0);

  const onDrop = (e: DragEvent<HTMLButtonElement>) => {
    e.preventDefault();
    depth.current = 0;
    setOver(false);
    const files = Array.from(e.dataTransfer.files);
    if (files.length) onFiles(files);
  };

  return (
    <>
      <button
        type="button"
        className={`dropzone${over ? " is-over" : ""}`}
        onClick={() => input.current?.click()}
        onDragEnter={(e) => {
          e.preventDefault();
          depth.current += 1;
          setOver(true);
        }}
        onDragOver={(e) => e.preventDefault()}
        onDragLeave={() => {
          depth.current -= 1;
          if (depth.current <= 0) setOver(false);
        }}
        onDrop={onDrop}
      >
        <Plus size={16} strokeWidth={1.75} aria-hidden />
        <span className="dropzone__text">
          <span className="dropzone__title">{over ? "Release to add" : "Add files or drop here"}</span>
          <span className="dropzone__limits">{limitsText}</span>
        </span>
      </button>
      <input
        ref={input}
        id="file-input"
        className="visually-hidden"
        type="file"
        multiple
        accept={ACCEPT}
        aria-label="Upload documents"
        tabIndex={-1}
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (files.length) onFiles(files);
        }}
      />
    </>
  );
}
