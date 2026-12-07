import { Router, type Request, type Response } from "express";
import {
  buildProfilePostOgHtml,
  fetchProfilePostOgMeta,
  parseProfilePostShareId,
  renderProfilePostOgJpeg,
} from "../lib/profilePostOg";
import { apiPublicOrigin } from "../lib/shareOgCommon";

export const ogProfilePostRouter = Router();

/** Public HTML with Open Graph tags for shared profile posts. */
ogProfilePostRouter.get("/profile-post/:postId", async (req: Request, res: Response) => {
  const postId = parseProfilePostShareId(req.params.postId);
  if (!postId) {
    res.status(400).send("Invalid post id");
    return;
  }

  const meta = await fetchProfilePostOgMeta(postId, {
    pageOrigin: req.get("x-share-origin"),
    apiOrigin: apiPublicOrigin(req),
  });
  if (!meta) {
    res.status(404).send("Post not found");
    return;
  }

  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=300, s-maxage=600");
  res.send(buildProfilePostOgHtml(meta));
});

/** Compressed JPEG for WhatsApp / Facebook link previews. */
ogProfilePostRouter.get("/profile-post/:postId/image", async (req: Request, res: Response) => {
  const postId = parseProfilePostShareId(req.params.postId);
  if (!postId) {
    res.status(400).send("Invalid post id");
    return;
  }

  const rendered = await renderProfilePostOgJpeg(postId);
  if (!rendered) {
    res.status(404).send("Image not found");
    return;
  }

  res.setHeader("Content-Type", "image/jpeg");
  res.setHeader("Cache-Control", "public, max-age=86400, s-maxage=86400");
  res.send(rendered.jpeg);
});
