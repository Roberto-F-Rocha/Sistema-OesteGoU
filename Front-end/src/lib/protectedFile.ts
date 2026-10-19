import { api } from "@/lib/api";

export async function openProtectedFile(url: string) {
  // Open during the click, before awaiting the API, to preserve the browser gesture.
  const tab = window.open("about:blank", "_blank");
  if (!tab) throw new Error("Permita abrir uma nova aba para visualizar o documento.");
  tab.opener = null;
  try {
    const response = await api.get(url, { responseType: "blob" });
    const blobUrl = URL.createObjectURL(response.data); tab.location.href = blobUrl;
    setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
  } catch (cause) { tab.close(); throw cause; }
}

export async function downloadProtectedFile(url: string, fileName: string) {
  const response = await api.get(url, { responseType: "blob" });
  const blobUrl = URL.createObjectURL(response.data);
  const link = document.createElement("a");
  link.href = blobUrl;
  link.download = fileName || "documento";
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
}

export async function listProtectedDocuments<T extends { id: number }>(params: Record<string, unknown> = {}) {
  const documents = new Map<number, T>(); let before: number | null = null;
  do {
    const { data } = await api.get<{ documents: T[]; nextCursor: number | null }>("/admin/documents", { params: { ...params, paged: "1", ...(before ? { before } : {}) } });
    data.documents.forEach((document) => documents.set(document.id, document));
    if (data.nextCursor !== null && data.nextCursor === before) throw new Error("Não foi possível avançar no histórico de documentos.");
    before = data.nextCursor;
  } while (before !== null);
  return [...documents.values()];
}

export async function getProtectedFileObjectUrl(url: string) {
  const response = await api.get(url, { responseType: "blob" });
  return URL.createObjectURL(response.data);
}
