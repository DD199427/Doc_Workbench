interface Props {
  documentIds: string[];
  filenameById: Map<string, string>;
}

export function ProvenanceBadge({ documentIds, filenameById }: Props) {
  return (
    <span className="provenance">
      {documentIds.map((id) => (
        <span key={id} className="provenance-chip" title="Source document">
          {filenameById.get(id) ?? id}
        </span>
      ))}
    </span>
  );
}
