import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { apiPatch, apiPost } from "@/lib/api";
import {
  clearStoriesCache,
  defaultStoryDescription,
  normalizeStory,
  slugifyStoryLabel,
  storyPath,
  type StoryVideo,
} from "@/lib/stories";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ExternalLink, Loader2, Pencil, Plus, Trash2 } from "lucide-react";

const VIDEO_TYPES = new Set(["video/mp4", "video/webm", "video/quicktime"]);
const VIDEO_MAX = 12 * 1024 * 1024;

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Could not read file"));
    reader.readAsDataURL(file);
  });
}

type EditDraft = {
  label: string;
  slug: string;
  description: string;
  eyebrow: string;
  category: string;
  ctaLabel: string;
  ctaHref: string;
};

function draftFromStory(story: StoryVideo): EditDraft {
  return {
    label: story.label || "",
    slug: story.slug || slugifyStoryLabel(story.label),
    description: story.description?.trim() || defaultStoryDescription(story),
    eyebrow: story.eyebrow?.trim() || "",
    category: story.category?.trim() || "",
    ctaLabel: story.ctaLabel?.trim() || "",
    ctaHref: story.ctaHref?.trim() || "",
  };
}

export function StoryAdminEditDialog({
  story,
  open,
  onOpenChange,
  onSaved,
}: {
  story: StoryVideo | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: (story: StoryVideo) => void;
}) {
  const [draft, setDraft] = useState<EditDraft | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open && story) setDraft(draftFromStory(story));
  }, [open, story]);

  async function save() {
    if (!story || !draft) return;
    if (!draft.label.trim()) {
      window.alert("Title is required.");
      return;
    }
    setSaving(true);
    try {
      const res = await apiPatch<{ video?: StoryVideo }>(
        "/api/admin/engagement/watch/videos",
        {
          videoUrl: story.url,
          label: draft.label.trim(),
          slug: draft.slug.trim() || undefined,
          description: draft.description.trim() || null,
          eyebrow: draft.eyebrow.trim() || null,
          category: draft.category.trim() || null,
          ctaLabel: draft.ctaLabel.trim() || null,
          ctaHref: draft.ctaHref.trim() || null,
          posterUrl: story.poster || null,
        },
      );
      if (!res.video) throw new Error("Update failed");
      const next = normalizeStory({ ...story, ...res.video });
      clearStoriesCache();
      onSaved(next);
      onOpenChange(false);
    } catch (err) {
      window.alert(err instanceof Error ? err.message : "Could not save story");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Edit story</DialogTitle>
          <DialogDescription>
            Update the title and text shown on the Stories landing page.
          </DialogDescription>
        </DialogHeader>
        {draft ? (
          <div className="grid gap-3 py-1">
            <div className="grid gap-1.5">
              <Label htmlFor="story-title">Title</Label>
              <Input
                id="story-title"
                value={draft.label}
                onChange={(e) => {
                  const label = e.target.value;
                  setDraft((d) =>
                    d
                      ? {
                          ...d,
                          label,
                          slug:
                            !d.slug ||
                            d.slug === slugifyStoryLabel(d.label)
                              ? slugifyStoryLabel(label)
                              : d.slug,
                        }
                      : d,
                  );
                }}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="story-slug">URL slug</Label>
              <Input
                id="story-slug"
                value={draft.slug}
                onChange={(e) =>
                  setDraft((d) =>
                    d ? { ...d, slug: slugifyStoryLabel(e.target.value) } : d,
                  )
                }
              />
              <p className="text-xs text-muted-foreground">
                /stories/{draft.slug || "…"}
              </p>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="story-eyebrow">Eyebrow</Label>
              <Input
                id="story-eyebrow"
                placeholder="EVERYDAY LIFE · FEATURED STORY"
                value={draft.eyebrow}
                onChange={(e) =>
                  setDraft((d) => (d ? { ...d, eyebrow: e.target.value } : d))
                }
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="story-description">Description</Label>
              <Textarea
                id="story-description"
                rows={5}
                value={draft.description}
                onChange={(e) =>
                  setDraft((d) =>
                    d ? { ...d, description: e.target.value } : d,
                  )
                }
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="story-category">Category</Label>
              <Input
                id="story-category"
                placeholder="Everyday life"
                value={draft.category}
                onChange={(e) =>
                  setDraft((d) => (d ? { ...d, category: e.target.value } : d))
                }
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="story-cta-label">CTA label</Label>
              <Input
                id="story-cta-label"
                placeholder="Find a babysitter"
                value={draft.ctaLabel}
                onChange={(e) =>
                  setDraft((d) => (d ? { ...d, ctaLabel: e.target.value } : d))
                }
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="story-cta-href">CTA link</Label>
              <Input
                id="story-cta-href"
                placeholder="/onboarding?role=client"
                value={draft.ctaHref}
                onChange={(e) =>
                  setDraft((d) => (d ? { ...d, ctaHref: e.target.value } : d))
                }
              />
            </div>
          </div>
        ) : null}
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={saving}
          >
            Cancel
          </Button>
          <Button type="button" onClick={() => void save()} disabled={saving}>
            {saving ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Saving…
              </>
            ) : (
              "Save story"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function StoryAdminAddDialog({
  open,
  onOpenChange,
  onAdded,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAdded: (story: StoryVideo) => void;
}) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [label, setLabel] = useState("");
  const [description, setDescription] = useState("");
  const [eyebrow, setEyebrow] = useState("");
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (!open) {
      setFile(null);
      setLabel("");
      setDescription("");
      setEyebrow("");
      if (fileRef.current) fileRef.current.value = "";
    }
  }, [open]);

  async function upload() {
    if (!file) {
      window.alert("Choose a video file.");
      return;
    }
    if (!VIDEO_TYPES.has(file.type)) {
      window.alert("Choose an MP4, WebM, or MOV video.");
      return;
    }
    if (file.size > VIDEO_MAX) {
      window.alert("Video must be under 12 MB.");
      return;
    }
    setUploading(true);
    try {
      const dataBase64 = await readFileAsDataUrl(file);
      const title =
        label.trim() ||
        file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ");
      const res = await apiPost<{ video?: StoryVideo }>(
        "/api/admin/engagement/watch/videos",
        {
          fileName: file.name,
          contentType: file.type,
          dataBase64,
          label: title,
          description: description.trim() || undefined,
          eyebrow: eyebrow.trim() || undefined,
        },
      );
      if (!res.video) throw new Error("Upload failed");
      clearStoriesCache();
      onAdded(normalizeStory(res.video));
      onOpenChange(false);
    } catch (err) {
      window.alert(err instanceof Error ? err.message : "Could not add video");
    } finally {
      setUploading(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Add story video</DialogTitle>
          <DialogDescription>
            Upload a short video and set the title and description.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 py-1">
          <div className="grid gap-1.5">
            <Label htmlFor="story-file">Video file</Label>
            <Input
              id="story-file"
              ref={fileRef}
              type="file"
              accept="video/mp4,video/webm,video/quicktime"
              onChange={(e) => {
                const next = e.target.files?.[0] || null;
                setFile(next);
                if (next && !label.trim()) {
                  setLabel(
                    next.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " "),
                  );
                }
              }}
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="add-title">Title</Label>
            <Input
              id="add-title"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="add-eyebrow">Eyebrow (optional)</Label>
            <Input
              id="add-eyebrow"
              placeholder="EVERYDAY LIFE · FEATURED STORY"
              value={eyebrow}
              onChange={(e) => setEyebrow(e.target.value)}
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="add-description">Description</Label>
            <Textarea
              id="add-description"
              rows={4}
              placeholder="A short story about how Tebnu helps…"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
        </div>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={uploading}
          >
            Cancel
          </Button>
          <Button type="button" onClick={() => void upload()} disabled={uploading}>
            {uploading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Uploading…
              </>
            ) : (
              <>
                <Plus className="mr-2 h-4 w-4" />
                Add story
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function StoryAdminToolbar({
  onAdd,
  className,
}: {
  onAdd: () => void;
  className?: string;
}) {
  return (
    <div className={className}>
      <Button type="button" onClick={onAdd} className="gap-2">
        <Plus className="h-4 w-4" />
        Add video
      </Button>
    </div>
  );
}

export function StoryAdminCardActions({
  story,
  onEdit,
  onDelete,
  deleting,
}: {
  story?: Pick<StoryVideo, "slug"> | null;
  onEdit: () => void;
  onDelete: () => void;
  deleting?: boolean;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {story?.slug ? (
        <Button asChild size="sm" variant="outline" className="gap-1.5">
          <Link to={storyPath(story.slug)} target="_blank" rel="noreferrer">
            <ExternalLink className="h-3.5 w-3.5" />
            Open page
          </Link>
        </Button>
      ) : null}
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="gap-1.5"
        onClick={onEdit}
      >
        <Pencil className="h-3.5 w-3.5" />
        Edit
      </Button>
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="gap-1.5 text-rose-600 hover:bg-rose-50 hover:text-rose-700"
        disabled={deleting}
        onClick={onDelete}
      >
        {deleting ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <Trash2 className="h-3.5 w-3.5" />
        )}
        Delete
      </Button>
    </div>
  );
}
