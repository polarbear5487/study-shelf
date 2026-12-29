import { uid } from "./model";

// Keep pasted data URLs out of the editing surface. The persisted Markdown
// always includes its original image bytes, so the JSON backup is portable.
export class ImageDraft {
  private images = new Map<string, string>();
  add(url: string) {
    const key = "shelf-image:" + uid();
    this.images.set(key, url);
    return key;
  }
  compact(markdown: string) {
    return markdown.replace(
      /data:image\/(?:png|jpe?g|webp|gif|avif);base64,[A-Za-z0-9+/=]+/gi,
      (url) => this.add(url),
    );
  }
  expand(markdown: string) {
    return markdown.replace(
      /shelf-image:[\da-f-]+/g,
      (key) => this.images.get(key) ?? key,
    );
  }
}
