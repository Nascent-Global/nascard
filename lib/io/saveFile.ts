import { isTauri } from "@tauri-apps/api/core";

/**
 * Saves a file for the user: a "Save as" window in the native app, a download in the browser.
 * Returns false when the user cancels.
 */
export async function saveFile(
  filename: string,
  content: string | Blob,
  mimeType = "application/octet-stream"
): Promise<boolean> {
  const blob = typeof content === "string" ? new Blob([content], { type: mimeType }) : content;

  if (isTauri()) {
    const [{ save }, { writeFile }] = await Promise.all([
      import("@tauri-apps/plugin-dialog"),
      import("@tauri-apps/plugin-fs"),
    ]);
    const extension = filename.split(".").pop() ?? "";
    try {
      const path = await save({
        defaultPath: filename,
        filters: [{ name: extension.toUpperCase(), extensions: [extension] }],
      });
      if (!path) return false;
      await writeFile(path, new Uint8Array(await blob.arrayBuffer()));
      return true;
    } catch (err) {
      // Tauri rejects with plain strings
      console.error("Saving failed:", err);
      throw new Error("Could not save the file. Try another folder.");
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Large files need the URL for a moment after the click
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return true;
}
