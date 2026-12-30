// src/lib/downloadFile.js
// Saves a blob through a temporary link, so no server is involved. The URL is released a moment later, after the
// browser has started the download.
export function downloadFile(blob, name) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = name
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 0)
}
