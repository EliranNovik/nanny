import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import { Button } from "@/components/ui/button";
import { apiPost } from "@/lib/api";
import { cn } from "@/lib/utils";
import {
  Bold,
  ExternalLink,
  Heading1,
  Heading2,
  ImagePlus,
  List,
  Loader2,
  Type,
  Video,
} from "lucide-react";
import {
  EMAIL_EDITOR_MEDIA_CSS,
  appendVideoBesideRow,
  bindEditorMediaDrag,
  editorHtmlToTextBody,
  extractBodyImages,
  extractBodyVideos,
  handleEditorMediaClick,
  insertEditorMediaHtml,
  removeMediaUrlFromText,
  textBodyToEditorHtml,
  videoMarkdown,
} from "@/pages/admin/engagement/emailBodyEditorUtils";
import { watchCompatStoryHref } from "@/lib/watchPlaylist";

const IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);
const VIDEO_TYPES = new Set([
  "video/mp4",
  "video/webm",
  "video/quicktime",
]);
const IMAGE_MAX = 5 * 1024 * 1024;
const VIDEO_MAX = 12 * 1024 * 1024;

export type EmailBodyEditorHandle = {
  getTextBody: () => string;
  focus: () => void;
};

type Props = {
  value: string;
  onChange: (text: string) => void;
  disabled?: boolean;
  className?: string;
  minHeightClassName?: string;
  /** When this key changes, the editor HTML is re-seeded from `value`. */
  seedKey?: string | number;
};

export const EmailBodyEditor = forwardRef<EmailBodyEditorHandle, Props>(
  function EmailBodyEditor(
    {
      value,
      onChange,
      disabled = false,
      className,
      minHeightClassName = "min-h-[220px]",
      seedKey,
    },
    ref,
  ) {
    const bodyRef = useRef<HTMLDivElement | null>(null);
    const imageFileRef = useRef<HTMLInputElement | null>(null);
    const videoFileRef = useRef<HTMLInputElement | null>(null);
    const besideRowRef = useRef<HTMLElement | null>(null);
    const [uploading, setUploading] = useState(false);
    const [uploadProgress, setUploadProgress] = useState<string | null>(null);
    const [mediaUrlDraft, setMediaUrlDraft] = useState("");
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
      if (!bodyRef.current) return;
      bodyRef.current.innerHTML = textBodyToEditorHtml(value);
      // Re-seed when opening a different draft / entering edit
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [seedKey]);

    useEffect(() => {
      const el = bodyRef.current;
      if (!el || disabled) return;
      return bindEditorMediaDrag(el, () => {
        onChange(editorHtmlToTextBody(el));
      });
    }, [seedKey, disabled, onChange]);

    useEffect(() => {
      const el = bodyRef.current;
      if (!el) return;
      const onAddBeside = (event: Event) => {
        const detail = (event as CustomEvent<{ row: HTMLElement }>).detail;
        if (!detail?.row) return;
        besideRowRef.current = detail.row;
        videoFileRef.current?.click();
      };
      el.addEventListener("tebnu-add-video-beside", onAddBeside);
      return () => el.removeEventListener("tebnu-add-video-beside", onAddBeside);
    }, [seedKey]);

    useImperativeHandle(ref, () => ({
      getTextBody: () => {
        if (!bodyRef.current) return value;
        return editorHtmlToTextBody(bodyRef.current);
      },
      focus: () => bodyRef.current?.focus(),
    }));

    const bodyImages = useMemo(() => extractBodyImages(value), [value]);
    const bodyVideos = useMemo(() => extractBodyVideos(value), [value]);

    function syncBodyFromEditor() {
      const el = bodyRef.current;
      if (!el) return;
      onChange(editorHtmlToTextBody(el));
    }

    function removeMediaByUrl(url: string) {
      const next = removeMediaUrlFromText(
        bodyRef.current ? editorHtmlToTextBody(bodyRef.current) : value,
        url,
      );
      onChange(next);
      if (bodyRef.current) {
        bodyRef.current.innerHTML = textBodyToEditorHtml(next);
      }
    }

    function runEditorCommand(command: string, commandValue?: string) {
      bodyRef.current?.focus();
      document.execCommand(command, false, commandValue);
      syncBodyFromEditor();
    }

    function applySizeSpan(size: "lg" | "md" | "sm") {
      bodyRef.current?.focus();
      const selection = window.getSelection();
      if (!selection || selection.rangeCount === 0 || selection.isCollapsed) {
        const placeholder =
          size === "lg"
            ? "large text"
            : size === "md"
              ? "medium text"
              : "small text";
        document.execCommand(
          "insertHTML",
          false,
          `<span data-size="${size}" class="tebnu-size-${size}">${placeholder}</span>`,
        );
        syncBodyFromEditor();
        return;
      }
      const range = selection.getRangeAt(0);
      const selected = range.extractContents();
      const span = document.createElement("span");
      span.dataset.size = size;
      span.className = `tebnu-size-${size}`;
      span.appendChild(selected);
      range.insertNode(span);
      selection.removeAllRanges();
      const next = document.createRange();
      next.selectNodeContents(span);
      selection.addRange(next);
      syncBodyFromEditor();
    }

    function insertAtCursor(snippet: string) {
      const el = bodyRef.current;
      if (!el) {
        onChange(`${value.trimEnd()}\n\n${snippet}\n`);
        return;
      }
      insertEditorMediaHtml(el, snippet);
      syncBodyFromEditor();
    }

    function readFileAsDataUrl(file: File): Promise<string> {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(new Error("Could not read file"));
        reader.readAsDataURL(file);
      });
    }

    async function uploadMediaFiles(files: FileList | File[]) {
      const list = Array.from(files);
      if (!list.length) return;

      setUploading(true);
      setError(null);
      try {
        for (let i = 0; i < list.length; i++) {
          const file = list[i];
          const isImage = IMAGE_TYPES.has(file.type);
          const isVideo = VIDEO_TYPES.has(file.type);
          if (!isImage && !isVideo) {
            setError(
              `"${file.name}" is not a supported image or video type.`,
            );
            continue;
          }
          if (isImage && file.size > IMAGE_MAX) {
            setError(`"${file.name}" must be under 5 MB.`);
            continue;
          }
          if (isVideo && file.size > VIDEO_MAX) {
            setError(`"${file.name}" must be under 12 MB.`);
            continue;
          }
          setUploadProgress(
            list.length > 1
              ? `Uploading ${i + 1} of ${list.length}…`
              : "Uploading…",
          );
          const dataBase64 = await readFileAsDataUrl(file);
          const alt = file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ");
          const res = await apiPost<{
            markdown: string;
            url: string;
            alt: string;
            kind?: string;
          }>("/api/admin/engagement/template-images", {
            fileName: file.name,
            contentType: file.type,
            dataBase64,
            alt,
          });
          const besideRow = besideRowRef.current;
          if (
            besideRow &&
            bodyRef.current?.contains(besideRow) &&
            (res.kind === "video" || VIDEO_TYPES.has(file.type))
          ) {
            appendVideoBesideRow(besideRow, res.url, res.alt || alt);
            syncBodyFromEditor();
            setUploadProgress("Video added beside");
          } else {
            insertAtCursor(res.markdown);
            if (res.kind === "video" || VIDEO_TYPES.has(file.type)) {
              setUploadProgress("Video added — scrolled into view");
            }
          }
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Upload failed");
      } finally {
        setUploading(false);
        besideRowRef.current = null;
        window.setTimeout(() => setUploadProgress(null), 1800);
        if (imageFileRef.current) imageFileRef.current.value = "";
        if (videoFileRef.current) videoFileRef.current.value = "";
      }
    }

    function insertMediaUrlBesideOrCursor(url: string, isVideo: boolean) {
      const besideRow = besideRowRef.current;
      if (isVideo && besideRow && bodyRef.current?.contains(besideRow)) {
        appendVideoBesideRow(besideRow, url, "Watch video");
        besideRowRef.current = null;
        syncBodyFromEditor();
        return;
      }
      if (isVideo) insertAtCursor(videoMarkdown(url));
      else insertAtCursor(`![image](${url})`);
    }

    function insertMediaUrl() {
      const url = mediaUrlDraft.trim();
      if (!/^https?:\/\//i.test(url)) {
        setError("Paste a full https image or video URL.");
        return;
      }
      setError(null);
      const isVideo =
        /\.(mp4|webm|mov)(\?|$)/i.test(url) ||
        /youtube\.com|youtu\.be|vimeo\.com/i.test(url);
      insertMediaUrlBesideOrCursor(url, isVideo);
      setMediaUrlDraft("");
    }

    const busy = disabled || uploading;

    return (
      <div className={cn("space-y-2", className)}>
        <input
          ref={imageFileRef}
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp,image/gif"
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) void uploadMediaFiles(e.target.files);
          }}
        />
        <input
          ref={videoFileRef}
          type="file"
          multiple
          accept="video/mp4,video/webm,video/quicktime"
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) void uploadMediaFiles(e.target.files);
          }}
        />
        <div className="overflow-visible rounded-xl bg-zinc-100 dark:bg-zinc-800">
          <div className="flex flex-wrap items-center gap-0.5 border-b border-zinc-200/80 px-1.5 py-1.5 dark:border-zinc-700">
            {(
              [
                {
                  key: "bold",
                  label: "Bold",
                  icon: Bold,
                  onClick: () => runEditorCommand("bold"),
                },
                {
                  key: "title",
                  label: "Title",
                  icon: Heading1,
                  onClick: () => runEditorCommand("formatBlock", "h1"),
                },
                {
                  key: "heading",
                  label: "Heading",
                  icon: Heading2,
                  onClick: () => runEditorCommand("formatBlock", "h2"),
                },
                {
                  key: "body",
                  label: "Body size",
                  icon: Type,
                  onClick: () => runEditorCommand("formatBlock", "p"),
                },
                {
                  key: "list",
                  label: "Bullet list",
                  icon: List,
                  onClick: () => runEditorCommand("insertUnorderedList"),
                },
              ] as const
            ).map((action) => {
              const Icon = action.icon;
              return (
                <button
                  key={action.key}
                  type="button"
                  title={action.label}
                  aria-label={action.label}
                  disabled={busy}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={action.onClick}
                  className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-zinc-600 transition hover:bg-white hover:text-zinc-900 disabled:opacity-50 dark:text-zinc-300 dark:hover:bg-zinc-900 dark:hover:text-zinc-50"
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{action.label}</span>
                </button>
              );
            })}
            <span className="mx-1 hidden h-5 w-px bg-zinc-300 sm:block dark:bg-zinc-600" />
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                title="Large text"
                aria-label="Large text"
                disabled={busy}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => applySizeSpan("lg")}
                className="inline-flex h-8 items-center rounded-lg px-2 text-[13px] font-extrabold text-zinc-600 transition hover:bg-white hover:text-zinc-900 disabled:opacity-50 dark:text-zinc-300 dark:hover:bg-zinc-900"
              >
                A
              </button>
              <button
                type="button"
                title="Medium text"
                aria-label="Medium text"
                disabled={busy}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => applySizeSpan("md")}
                className="inline-flex h-8 items-center rounded-lg px-2 text-[12px] font-bold text-zinc-600 transition hover:bg-white hover:text-zinc-900 disabled:opacity-50 dark:text-zinc-300 dark:hover:bg-zinc-900"
              >
                A
              </button>
              <button
                type="button"
                title="Small text"
                aria-label="Small text"
                disabled={busy}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => applySizeSpan("sm")}
                className="inline-flex h-8 items-center rounded-lg px-2 text-[10px] font-semibold text-zinc-500 transition hover:bg-white hover:text-zinc-900 disabled:opacity-50 dark:text-zinc-400 dark:hover:bg-zinc-900"
              >
                A
              </button>
            </div>
            <span className="mx-1 hidden h-5 w-px bg-zinc-300 sm:block dark:bg-zinc-600" />
            <button
              type="button"
              title="Add images (multiple)"
              aria-label="Add images"
              disabled={busy}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                besideRowRef.current = null;
                imageFileRef.current?.click();
              }}
              className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-zinc-600 transition hover:bg-white hover:text-zinc-900 disabled:opacity-50 dark:text-zinc-300 dark:hover:bg-zinc-900"
            >
              {uploading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <ImagePlus className="h-3.5 w-3.5" />
              )}
              <span className="hidden sm:inline">
                {uploadProgress || "Images"}
              </span>
            </button>
            <button
              type="button"
              title="Add videos (multiple)"
              aria-label="Add videos"
              disabled={busy}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                besideRowRef.current = null;
                videoFileRef.current?.click();
              }}
              className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-zinc-600 transition hover:bg-white hover:text-zinc-900 disabled:opacity-50 dark:text-zinc-300 dark:hover:bg-zinc-900"
            >
              <Video className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Video</span>
            </button>
          </div>
          <style>{`
            .tebnu-template-editor h1 { font-size: 1.5rem; font-weight: 800; line-height: 1.25; margin: 0 0 0.5rem; }
            .tebnu-template-editor h2 { font-size: 1.25rem; font-weight: 700; line-height: 1.3; margin: 0 0 0.5rem; }
            .tebnu-template-editor h3 { font-size: 1.05rem; font-weight: 700; line-height: 1.35; margin: 0 0 0.4rem; }
            .tebnu-template-editor p { margin: 0 0 0.65rem; }
            .tebnu-template-editor ul { margin: 0 0 0.65rem; padding-left: 1.25rem; list-style: disc; }
            .tebnu-template-editor li { margin: 0 0 0.25rem; }
            .tebnu-template-editor strong, .tebnu-template-editor b { font-weight: 700; }
            .tebnu-template-editor img { max-width: 100%; height: auto; border-radius: 0.75rem; margin: 0.5rem 0; display: block; }
            .tebnu-template-editor .tebnu-size-lg { font-size: 22px; font-weight: 700; line-height: 1.35; }
            .tebnu-template-editor .tebnu-size-md { font-size: 18px; font-weight: 600; line-height: 1.4; }
            .tebnu-template-editor .tebnu-size-sm { font-size: 13px; font-weight: 400; color: #71717a; line-height: 1.5; }
            ${EMAIL_EDITOR_MEDIA_CSS}
          `}</style>
          <div
            ref={bodyRef}
            contentEditable={!disabled}
            suppressContentEditableWarning
            role="textbox"
            aria-multiline="true"
            aria-label="Email body"
            onInput={syncBodyFromEditor}
            onBlur={syncBodyFromEditor}
            onClick={(e) => {
              handleEditorMediaClick(e, bodyRef.current, syncBodyFromEditor);
            }}
            data-placeholder="Write the email body. Drag media to reposition, or use ↑ ↓ × on each block."
            className={cn(
              "tebnu-template-editor w-full max-h-[640px] resize-y overflow-x-hidden overflow-y-auto bg-white px-3 py-2.5 text-sm leading-relaxed outline-none empty:before:pointer-events-none empty:before:text-zinc-400 empty:before:content-[attr(data-placeholder)] dark:bg-zinc-900 dark:empty:before:text-zinc-500",
              minHeightClassName,
              disabled && "pointer-events-none opacity-60",
            )}
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            value={mediaUrlDraft}
            onChange={(e) => setMediaUrlDraft(e.target.value)}
            placeholder="Paste image or video URL (YouTube, Vimeo, mp4…)"
            disabled={busy}
            className="h-8 min-w-[180px] flex-1 rounded-full bg-zinc-100 px-3 text-xs outline-none ring-orange-500/30 focus:ring-2 disabled:opacity-50 dark:bg-zinc-800"
          />
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-8 rounded-full border-0 bg-zinc-100 text-xs dark:bg-zinc-800"
            disabled={!mediaUrlDraft.trim() || busy}
            onClick={insertMediaUrl}
          >
            Insert URL
          </Button>
        </div>
        {bodyImages.length || bodyVideos.length ? (
          <div className="flex gap-2 overflow-x-auto pb-1">
            {bodyImages.map((img) => (
              <div
                key={img.url}
                className="relative shrink-0 overflow-hidden rounded-lg bg-zinc-100 dark:bg-zinc-800"
              >
                <button
                  type="button"
                  title="Re-insert at cursor"
                  disabled={busy}
                  className="block disabled:opacity-50"
                  onClick={() => insertAtCursor(`![${img.alt}](${img.url})`)}
                >
                  <img
                    src={img.url}
                    alt={img.alt}
                    className="h-14 w-20 object-cover"
                  />
                </button>
                <button
                  type="button"
                  title="Remove image"
                  aria-label="Remove image"
                  disabled={busy}
                  className="absolute right-1 top-1 inline-flex h-5 w-5 items-center justify-center rounded-full bg-zinc-900/80 text-xs font-bold text-white hover:bg-rose-600 disabled:opacity-50"
                  onClick={() => removeMediaByUrl(img.url)}
                >
                  ×
                </button>
              </div>
            ))}
            {bodyVideos.map((vid) => (
              <div
                key={vid.url}
                className="relative shrink-0 overflow-hidden rounded-lg bg-[#0B1220]"
              >
                <button
                  type="button"
                  title="Re-insert video"
                  disabled={busy}
                  className="relative block h-14 w-20 disabled:opacity-50"
                  onClick={() =>
                    insertAtCursor(
                      videoMarkdown(
                        vid.url,
                        vid.label === "Watch video" ? undefined : vid.label,
                      ),
                    )
                  }
                >
                  <img
                    src={`${vid.url.split("?")[0]}.jpg`}
                    alt=""
                    className="h-14 w-20 object-cover"
                    onError={(e) => {
                      const el = e.currentTarget;
                      const frame = `${vid.url.split("?")[0]}.frame.jpg`;
                      if (!el.dataset.triedFrame) {
                        el.dataset.triedFrame = "1";
                        el.src = frame;
                        return;
                      }
                      el.style.display = "none";
                    }}
                  />
                  <span className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-0.5 bg-black/25 text-[10px] font-bold text-white">
                    <Video className="h-4 w-4 text-orange-400" />
                    Video
                  </span>
                </button>
                <a
                  href={watchCompatStoryHref({
                    url: vid.url,
                    label: vid.label || "Watch video",
                  })}
                  target="_blank"
                  rel="noreferrer"
                  title="Open Stories page for this video"
                  className="absolute bottom-1 left-1 inline-flex h-5 w-5 items-center justify-center rounded-full bg-orange-500 text-white hover:bg-orange-400"
                  onClick={(e) => e.stopPropagation()}
                >
                  <ExternalLink className="h-3 w-3" />
                </a>
                <button
                  type="button"
                  title="Remove video"
                  aria-label="Remove video"
                  disabled={busy}
                  className="absolute right-1 top-1 inline-flex h-5 w-5 items-center justify-center rounded-full bg-zinc-900/80 text-xs font-bold text-white hover:bg-rose-600 disabled:opacity-50"
                  onClick={() => removeMediaByUrl(vid.url)}
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        ) : null}
        {bodyVideos.length ? (
          <p className="text-[11px] text-zinc-500">
            {bodyVideos.length} video{bodyVideos.length === 1 ? "" : "s"} in this
            email — look for the orange <span className="font-semibold">Video</span>{" "}
            bar, then drag or use ↑ ↓ to place it.
          </p>
        ) : null}
        {error ? (
          <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
            {error}
          </p>
        ) : null}
      </div>
    );
  },
);
