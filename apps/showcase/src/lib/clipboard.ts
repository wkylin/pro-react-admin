export const copyTextToClipboard = async (textToCopy: string): Promise<void> => {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(textToCopy)
    }
  } catch {
    /* Clipboard writes can be rejected without a user gesture or permission. */
  }
}
