import { toast } from "sonner";

export async function copyText(value: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    toast.error("Couldn't copy to the clipboard. Select the text and copy it yourself.");
    return false;
  }
}
