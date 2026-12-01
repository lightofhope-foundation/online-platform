"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import TaskList from "@tiptap/extension-task-list";
import TaskItem from "@tiptap/extension-task-item";
import Image from "@tiptap/extension-image";
import Placeholder from "@tiptap/extension-placeholder";
import Link from "@tiptap/extension-link";
import { uploadBunnyStorageFileDirect } from "@/lib/bunnyStorageUploadClient";
import type { AkteFileAttachment } from "@/lib/leadVault";

/**
 * TipTap toggles readonly checkboxes only in the DOM unless we sync back.
 * Mirror DOM checkbox state into the ProseMirror document.
 */
function syncTaskChecksFromDom(editor: Editor) {
  const boxes = editor.view.dom.querySelectorAll(
    'li[data-type="taskItem"] input[type="checkbox"]'
  );
  const checkedList: boolean[] = [];
  boxes.forEach((el) => {
    checkedList.push((el as HTMLInputElement).checked);
  });

  let i = 0;
  const { tr } = editor.state;
  let changed = false;
  editor.state.doc.descendants((node, pos) => {
    if (node.type.name !== "taskItem") return;
    const checked = checkedList[i++] ?? Boolean(node.attrs.checked);
    if (checked !== Boolean(node.attrs.checked)) {
      tr.setNodeMarkup(pos, undefined, { ...node.attrs, checked });
      changed = true;
    }
  });
  if (changed) {
    editor.view.dispatch(tr);
  }
}

function looksLikeHtml(value: string): boolean {
  return /<\/?[a-z][\s\S]*>/i.test(value);
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Plain-Text (Milanote/Alt) → HTML für TipTap. */
export function plainTextToAkteHtml(text: string): string {
  const raw = text.replace(/\r\n/g, "\n").trim();
  if (!raw) return "";
  if (looksLikeHtml(raw)) return raw;

  const lines = raw
    .split(/\n|•/)
    .map((l) => l.replace(/^\s*[-*]\s+/, "").trim())
    .filter(Boolean);

  if (lines.length <= 1) {
    return `<p>${escapeHtml(lines[0] ?? raw)}</p>`;
  }
  return `<ul>${lines.map((l) => `<li><p>${escapeHtml(l)}</p></li>`).join("")}</ul>`;
}

function hasInlinePasteImages(html: string): boolean {
  return /<img[\s>]/i.test(html);
}

const TRASH_SVG = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2m2 0v12a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V7h12Z" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M10 11v6M14 11v6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>`;

/** TipTap-Image: Hover-Löschen + kaputte CDN-URLs ausblenden. */
const AkteImage = Image.extend({
  addNodeView() {
    return ({ node, editor, getPos }) => {
      const wrap = document.createElement("span");
      wrap.className = "akte-inline-image-wrap";
      wrap.contentEditable = "false";

      let activeSrc =
        typeof node.attrs.src === "string" ? node.attrs.src : "";
      let loadGen = 0;

      const markBroken = (broken: boolean) => {
        if (broken) wrap.setAttribute("data-broken", "1");
        else wrap.removeAttribute("data-broken");
      };

      const img = document.createElement("img");
      img.className = "akte-inline-image";
      img.alt = typeof node.attrs.alt === "string" ? node.attrs.alt : "";
      // Sofort laden — lazy + Blob-Preview/NodeView verträgt sich schlecht
      img.loading = "eager";

      const applySrc = (src: string) => {
        activeSrc = src;
        const gen = ++loadGen;
        markBroken(false);
        img.onload = () => {
          if (gen !== loadGen) return;
          markBroken(false);
        };
        img.onerror = () => {
          // Veralteter Error nach src-Wechsel (z. B. revokeObjectURL) ignorieren
          if (gen !== loadGen) return;
          // Blob-Preview während Upload nie ausblenden
          if (activeSrc.startsWith("blob:")) return;
          markBroken(true);
        };
        img.src = src;
      };
      applySrc(activeSrc);

      const del = document.createElement("button");
      del.type = "button";
      del.className = "akte-inline-image-delete";
      del.title = "Bild entfernen";
      del.setAttribute("aria-label", "Bild entfernen");
      del.innerHTML = TRASH_SVG;
      del.addEventListener("mousedown", (e) => {
        e.preventDefault();
        e.stopPropagation();
      });
      del.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (typeof getPos !== "function") return;
        const pos = getPos();
        if (typeof pos !== "number") return;
        const current = editor.state.doc.nodeAt(pos);
        const size = current?.nodeSize ?? node.nodeSize;
        editor
          .chain()
          .focus()
          .deleteRange({ from: pos, to: pos + size })
          .run();
      });

      const syncDeleteUi = () => {
        wrap.dataset.editable = editor.isEditable ? "1" : "0";
      };
      syncDeleteUi();

      wrap.append(img, del);

      return {
        dom: wrap,
        update: (updated) => {
          if (updated.type.name !== "image") return false;
          const nextSrc =
            typeof updated.attrs.src === "string" ? updated.attrs.src : "";
          img.alt =
            typeof updated.attrs.alt === "string" ? updated.attrs.alt : "";
          if (nextSrc !== activeSrc) {
            applySrc(nextSrc);
          }
          syncDeleteUi();
          return true;
        },
      };
    };
  },
});

function ToolbarBtn({
  active,
  onClick,
  title,
  children,
  disabled,
}: {
  active?: boolean;
  onClick: () => void;
  title: string;
  children: React.ReactNode;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={`rounded-md px-2 py-1 text-xs font-medium transition disabled:opacity-40 ${
        active
          ? "bg-[#63eca9]/25 text-[#63eca9]"
          : "text-white/60 hover:bg-white/10 hover:text-white"
      }`}
    >
      {children}
    </button>
  );
}

function isImageAttachment(f: AkteFileAttachment): boolean {
  if ((f.contentType ?? "").startsWith("image/")) return true;
  return /\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(f.name);
}

function AttachmentsList({
  files,
  canRemove,
  onRemove,
}: {
  files: AkteFileAttachment[];
  canRemove?: boolean;
  onRemove?: (id: string) => void;
}) {
  const [preview, setPreview] = useState<{
    file: AkteFileAttachment;
    x: number;
    y: number;
  } | null>(null);
  const [lightbox, setLightbox] = useState<AkteFileAttachment | null>(null);

  useEffect(() => {
    if (!lightbox) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightbox(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [lightbox]);

  if (files.length === 0) return null;

  return (
    <div className="space-y-1.5">
      <p className="text-[11px] uppercase tracking-wide text-white/40">
        Anhänge
      </p>
      <ul className="space-y-1">
        {files.map((f) => {
          const isImg = isImageAttachment(f);
          return (
            <li
              key={f.id}
              className="flex items-center gap-2 rounded-lg border border-white/12 bg-black/30 px-2.5 py-1.5 text-xs text-white/80"
            >
              <span className="shrink-0 text-white/45" aria-hidden>
                {isImg ? "🖼️" : "📎"}
              </span>
              <button
                type="button"
                className="min-w-0 flex-1 truncate text-left text-[#63eca9] underline-offset-2 hover:underline"
                onClick={() => {
                  setPreview(null);
                  setLightbox(f);
                }}
                onMouseEnter={(e) => {
                  if (!isImg) return;
                  setPreview({ file: f, x: e.clientX, y: e.clientY });
                }}
                onMouseMove={(e) => {
                  if (!isImg) return;
                  setPreview((prev) =>
                    prev && prev.file.id === f.id
                      ? { ...prev, x: e.clientX, y: e.clientY }
                      : { file: f, x: e.clientX, y: e.clientY }
                  );
                }}
                onMouseLeave={() => setPreview(null)}
              >
                {f.name}
              </button>
              {canRemove && onRemove ? (
                <button
                  type="button"
                  onClick={() => onRemove(f.id)}
                  className="shrink-0 rounded px-1.5 py-0.5 text-[10px] text-white/40 hover:bg-white/10 hover:text-red-300"
                  title="Anhang entfernen"
                >
                  ✕
                </button>
              ) : null}
            </li>
          );
        })}
      </ul>

      {preview && isImageAttachment(preview.file) ? (
        <div
          className="pointer-events-none fixed z-[200] overflow-hidden rounded-lg border border-white/20 bg-[#0b1210] shadow-2xl"
          style={{
            left: Math.min(preview.x + 16, window.innerWidth - 240),
            top: Math.min(preview.y + 16, window.innerHeight - 180),
            width: 220,
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={preview.file.url}
            alt={preview.file.name}
            className="h-[140px] w-full object-contain bg-black/50"
          />
          <p className="truncate px-2 py-1 text-[10px] text-white/55">
            {preview.file.name}
          </p>
        </div>
      ) : null}

      {lightbox ? (
        <div
          className="fixed inset-0 z-[210] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal
          aria-label={lightbox.name}
          onClick={() => setLightbox(null)}
        >
          <div
            className="relative max-h-[90vh] w-full max-w-3xl overflow-hidden rounded-2xl border border-white/15 bg-[#14161c] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
              <p className="min-w-0 truncate text-sm text-white/85">
                {lightbox.name}
              </p>
              <button
                type="button"
                onClick={() => setLightbox(null)}
                className="shrink-0 rounded-full border border-white/15 px-3 py-1 text-xs text-white/70 hover:bg-white/10"
              >
                Schließen
              </button>
            </div>
            <div className="max-h-[calc(90vh-3.5rem)] overflow-auto p-4">
              {isImageAttachment(lightbox) ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={lightbox.url}
                  alt={lightbox.name}
                  className="mx-auto max-h-[75vh] max-w-full object-contain"
                />
              ) : (
                <div className="space-y-3 text-sm text-white/70">
                  <p>Vorschau für diesen Dateityp nicht möglich.</p>
                  <a
                    href={lightbox.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex rounded-full bg-[#63eca9] px-4 py-2 text-sm font-medium text-black"
                  >
                    Datei extern öffnen
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

type AkteRichNoteProps = {
  value?: string;
  editing: boolean;
  editable: boolean;
  placeholder?: string;
  clientId: string | null;
  clientName: string;
  attachments?: AkteFileAttachment[];
  saving?: boolean;
  onChange: (html: string) => void;
  onAttachmentsChange?: (files: AkteFileAttachment[]) => void;
  /** Speichern von HTML + Anhänge (Checkbox-Bestätigung / explizit) */
  onPersist?: (payload: {
    html: string;
    files: AkteFileAttachment[];
  }) => void | Promise<void>;
};

export function AkteRichNote({
  value,
  editing,
  editable,
  placeholder = "Notiz …",
  clientId,
  clientName,
  attachments = [],
  saving = false,
  onChange,
  onAttachmentsChange,
  onPersist,
}: AkteRichNoteProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const uploadingRef = useRef(false);
  const onChangeRef = useRef(onChange);
  const onPersistRef = useRef(onPersist);
  const onAttachmentsRef = useRef(onAttachmentsChange);
  const attachmentsRef = useRef(attachments);
  const checkboxBaselineRef = useRef<string>("");
  const editorRef = useRef<Editor | null>(null);
  const editableRef = useRef(editable);
  const editingRef = useRef(editing);
  const clientIdRef = useRef(clientId);
  const pasteUploadRef = useRef<(file: File) => Promise<void>>(async () => {});
  onChangeRef.current = onChange;
  onPersistRef.current = onPersist;
  onAttachmentsRef.current = onAttachmentsChange;
  attachmentsRef.current = attachments;
  editableRef.current = editable;
  editingRef.current = editing;
  clientIdRef.current = clientId;

  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [uploadName, setUploadName] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [checkboxDirty, setCheckboxDirty] = useState(false);
  const [localFiles, setLocalFiles] = useState<AkteFileAttachment[]>(attachments);

  useEffect(() => {
    setLocalFiles(attachments);
  }, [attachments]);

  const setFiles = useCallback((next: AkteFileAttachment[]) => {
    setLocalFiles(next);
    onAttachmentsRef.current?.(next);
  }, []);

  const editor = useEditor({
    extensions: [
      // StarterKit ab v3 enthält underline + link — separat konfigurieren, sonst Duplicate-Warnung
      StarterKit.configure({
        heading: false,
        codeBlock: false,
        blockquote: false,
        underline: false,
        link: false,
      }),
      Underline,
      TaskList,
      TaskItem.configure({
        nested: true,
        onReadOnlyChecked: (node, checked) => {
          if (!editableRef.current) return false;
          const ed = editorRef.current;
          if (!ed) return false;

          // Sofort Banner zeigen (TipTap synced DOM ≠ Dokument)
          setCheckboxDirty(true);

          let foundPos: number | null = null;
          ed.state.doc.descendants((n, pos) => {
            if (foundPos !== null) return false;
            if (n.type.name === "taskItem" && n === node) {
              foundPos = pos;
              return false;
            }
            return true;
          });

          if (foundPos !== null) {
            ed.view.dispatch(
              ed.state.tr.setNodeMarkup(foundPos, undefined, {
                ...node.attrs,
                checked,
              })
            );
            onChangeRef.current(ed.getHTML());
          } else {
            queueMicrotask(() => {
              syncTaskChecksFromDom(ed);
              onChangeRef.current(ed.getHTML());
            });
          }
          return true;
        },
      }),
      AkteImage.configure({
        inline: false,
        allowBase64: true,
        HTMLAttributes: { class: "akte-inline-image" },
      }),
      Link.configure({
        openOnClick: true,
        autolink: true,
        HTMLAttributes: {
          class: "akte-file-link",
          target: "_blank",
          rel: "noopener noreferrer",
        },
      }),
      Placeholder.configure({ placeholder }),
    ],
    content: plainTextToAkteHtml(value ?? "") || "",
    editable: editing,
    immediatelyRender: false,
    editorProps: {
      attributes: {
        class: "akte-prose min-h-[5.5rem] max-w-none outline-none",
      },
      handlePaste: (_view, event) => {
        if (!editingRef.current || !clientIdRef.current) return false;
        const data = event.clipboardData;
        if (!data) return false;

        let imageFile: File | null = null;
        for (const item of data.items ?? []) {
          if (item.type.startsWith("image/")) {
            imageFile = item.getAsFile();
            if (imageFile) break;
          }
        }
        if (!imageFile) {
          for (const file of Array.from(data.files ?? [])) {
            if (file.type.startsWith("image/")) {
              imageFile = file;
              break;
            }
          }
        }
        if (!imageFile) return false;

        event.preventDefault();
        void pasteUploadRef.current(imageFile);
        return true;
      },
    },
    onUpdate: ({ editor: ed }) => {
      onChangeRef.current(ed.getHTML());
    },
  });

  useEffect(() => {
    editorRef.current = editor;
  }, [editor]);

  const emitHtml = useCallback(() => {
    if (!editor) return;
    onChangeRef.current(editor.getHTML());
  }, [editor]);

  useEffect(() => {
    if (!editor) return;
    editor.setEditable(editing);
    editor.view.dom
      .querySelectorAll<HTMLElement>(".akte-inline-image-wrap")
      .forEach((el) => {
        el.dataset.editable = editing ? "1" : "0";
      });
    if (!editing) {
      checkboxBaselineRef.current = editor.getHTML();
      setCheckboxDirty(false);
    }
  }, [editor, editing]);

  // Sync from parent when leaving edit / after remote save
  useEffect(() => {
    if (!editor || editing) return;
    if (checkboxDirty) return;
    const next = plainTextToAkteHtml(value ?? "");
    const current = editor.getHTML();
    if (next === current) return;
    if (hasInlinePasteImages(current) && !hasInlinePasteImages(next)) {
      onChangeRef.current(current);
      return;
    }
    editor.commands.setContent(next || "", { emitUpdate: false });
    checkboxBaselineRef.current = editor.getHTML();
  }, [editor, value, editing, checkboxDirty]);

  useEffect(() => {
    if (!editor) return;
    const onKey = (event: KeyboardEvent) => {
      if (!editor.isEditable || event.key !== "Tab") return;
      event.preventDefault();
      if (event.shiftKey) {
        if (!editor.chain().focus().liftListItem("listItem").run()) {
          editor.chain().focus().liftListItem("taskItem").run();
        }
      } else if (!editor.chain().focus().sinkListItem("listItem").run()) {
        editor.chain().focus().sinkListItem("taskItem").run();
      }
    };
    const dom = editor.view.dom;
    dom.addEventListener("keydown", onKey);
    return () => dom.removeEventListener("keydown", onKey);
  }, [editor]);

  const replaceImageSrc = useCallback(
    (fromSrc: string, toSrc: string) => {
      if (!editor) return false;
      let replaced = false;
      editor.state.doc.descendants((node, pos) => {
        if (replaced) return false;
        if (node.type.name === "image" && node.attrs.src === fromSrc) {
          editor
            .chain()
            .command(({ tr }) => {
              tr.setNodeMarkup(pos, undefined, {
                ...node.attrs,
                src: toSrc,
              });
              return true;
            })
            .run();
          replaced = true;
          return false;
        }
        return true;
      });
      return replaced;
    },
    [editor]
  );

  const prepareUpload = useCallback(
    async (file: File) => {
      const prep = await fetch("/api/staff/akte-upload/prepare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientId,
          clientName,
          fileName: file.name || `upload-${Date.now()}`,
          contentType: file.type || "application/octet-stream",
        }),
      });
      const json = (await prep.json()) as {
        error?: string;
        putUrl?: string;
        accessKey?: string;
        publicUrl?: string;
      };
      if (!prep.ok || !json.putUrl || !json.accessKey || !json.publicUrl) {
        throw new Error(json.error || "Upload-Vorbereitung fehlgeschlagen");
      }
      await uploadBunnyStorageFileDirect(
        json.putUrl,
        json.accessKey,
        file,
        (pct) => setUploadPct(Math.round(pct))
      );
      return json.publicUrl;
    },
    [clientId, clientName]
  );

  /** Paste → Screenshot im Fließtext */
  const uploadPasteImage = useCallback(
    async (file: File) => {
      if (!clientId || !editor) return;
      if (uploadingRef.current) {
        setUploadError("Bitte warten — Upload läuft noch.");
        return;
      }
      uploadingRef.current = true;
      setUploadError(null);
      setUploadPct(0);
      setUploadName(file.name || "Screenshot");

      let previewUrl: string | null = URL.createObjectURL(file);
      try {
        const inserted = editor
          .chain()
          .focus()
          .insertContent({
            type: "image",
            attrs: { src: previewUrl, alt: "Screenshot" },
          })
          .run();
        if (!inserted) {
          editor
            .chain()
            .focus()
            .setImage({ src: previewUrl, alt: "Screenshot" })
            .run();
        }
        emitHtml();

        const publicUrl = await prepareUpload(file);
        const ok = replaceImageSrc(previewUrl, publicUrl);
        if (!ok) {
          editor
            .chain()
            .focus()
            .setImage({ src: publicUrl, alt: "Screenshot" })
            .run();
        }
        // Erst nach NodeView-src-Wechsel revoken — sonst onerror → data-broken
        const toRevoke = previewUrl;
        previewUrl = null;
        queueMicrotask(() => URL.revokeObjectURL(toRevoke));
        emitHtml();
        setUploadPct(100);
      } catch (e) {
        if (previewUrl) {
          const cleaned = editor
            .getHTML()
            .replace(
              new RegExp(
                `<img[^>]*src=["']${previewUrl.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}["'][^>]*>`,
                "gi"
              ),
              ""
            );
          editor.commands.setContent(cleaned || "", { emitUpdate: true });
          URL.revokeObjectURL(previewUrl);
        }
        setUploadError(e instanceof Error ? e.message : "Upload fehlgeschlagen");
        emitHtml();
      } finally {
        uploadingRef.current = false;
        window.setTimeout(() => {
          setUploadPct(null);
          setUploadName(null);
        }, 600);
      }
    },
    [clientId, editor, emitHtml, prepareUpload, replaceImageSrc]
  );

  pasteUploadRef.current = uploadPasteImage;

  /** Büroklammer → Anhangsliste (nie kaputtes img im Text) */
  const uploadAttachment = useCallback(
    async (file: File) => {
      if (!clientId) return;
      if (uploadingRef.current) {
        setUploadError("Bitte warten — Upload läuft noch.");
        return;
      }
      uploadingRef.current = true;
      setUploadError(null);
      setUploadPct(0);
      setUploadName(file.name || "Datei");

      try {
        const publicUrl = await prepareUpload(file);
        const entry: AkteFileAttachment = {
          id: `f_${Date.now().toString(36)}`,
          name: file.name || "Datei",
          url: publicUrl,
          contentType: file.type || undefined,
        };
        const next = [...attachmentsRef.current, entry];
        setFiles(next);
        setUploadPct(100);
      } catch (e) {
        setUploadError(e instanceof Error ? e.message : "Upload fehlgeschlagen");
      } finally {
        uploadingRef.current = false;
        window.setTimeout(() => {
          setUploadPct(null);
          setUploadName(null);
        }, 600);
      }
    },
    [clientId, prepareUpload, setFiles]
  );

  const saveCheckboxChanges = async () => {
    if (!editor) return;
    const html = editor.getHTML();
    onChangeRef.current(html);
    await onPersistRef.current?.({ html, files: localFiles });
    checkboxBaselineRef.current = html;
    setCheckboxDirty(false);
  };

  const discardCheckboxChanges = () => {
    if (!editor) return;
    const baseline = checkboxBaselineRef.current;
    editor.commands.setContent(baseline || "", { emitUpdate: false });
    onChangeRef.current(baseline);
    setCheckboxDirty(false);
  };

  const showEmpty =
    !editing &&
    !(value ?? "").trim() &&
    localFiles.length === 0 &&
    uploadPct === null;

  if (showEmpty) {
    return <p className="text-white/35 italic">Noch leer …</p>;
  }

  const checkboxSaveBar =
    !editing && editable && checkboxDirty ? (
      <div
        className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-400/35 bg-amber-400/15 px-3 py-2.5"
        role="status"
        aria-live="polite"
      >
        <span className="text-xs text-amber-50">
          {saving
            ? "Speichert …"
            : "Checkbox geändert — noch nicht gespeichert"}
        </span>
        <button
          type="button"
          onClick={() => void saveCheckboxChanges()}
          disabled={saving}
          aria-busy={saving}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#63eca9] px-3 py-1.5 text-xs font-semibold text-black disabled:opacity-70"
        >
          {saving ? (
            <>
              <span
                className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-black/30 border-t-black"
                aria-hidden
              />
              Speichert…
            </>
          ) : (
            "Änderung speichern"
          )}
        </button>
        <button
          type="button"
          onClick={discardCheckboxChanges}
          disabled={saving}
          className="rounded-full border border-white/20 px-3 py-1.5 text-xs text-white/75 hover:bg-white/5 disabled:opacity-50"
        >
          Verwerfen
        </button>
      </div>
    ) : null;

  return (
    <div className="akte-rich-root space-y-2">
      {/* Direkt unter Karten-Überschrift — auch bei langem Text sichtbar */}
      {checkboxSaveBar}

      {editing ? (
        <div className="flex flex-wrap items-center gap-0.5 rounded-lg border border-white/12 bg-black/30 p-1">
          <ToolbarBtn
            title="Fett"
            active={editor?.isActive("bold")}
            onClick={() => editor?.chain().focus().toggleBold().run()}
            disabled={uploadPct !== null}
          >
            <strong>B</strong>
          </ToolbarBtn>
          <ToolbarBtn
            title="Unterstrichen"
            active={editor?.isActive("underline")}
            onClick={() => editor?.chain().focus().toggleUnderline().run()}
            disabled={uploadPct !== null}
          >
            <span className="underline">U</span>
          </ToolbarBtn>
          <span className="mx-1 h-4 w-px bg-white/15" />
          <ToolbarBtn
            title="Stichpunkte"
            active={editor?.isActive("bulletList")}
            onClick={() => editor?.chain().focus().toggleBulletList().run()}
            disabled={uploadPct !== null}
          >
            • Liste
          </ToolbarBtn>
          <ToolbarBtn
            title="Nummerierung"
            active={editor?.isActive("orderedList")}
            onClick={() => editor?.chain().focus().toggleOrderedList().run()}
            disabled={uploadPct !== null}
          >
            1. Liste
          </ToolbarBtn>
          <ToolbarBtn
            title="Checkbox"
            active={editor?.isActive("taskList")}
            onClick={() => editor?.chain().focus().toggleTaskList().run()}
            disabled={uploadPct !== null}
          >
            ☑
          </ToolbarBtn>
          <span className="mx-1 h-4 w-px bg-white/15" />
          <ToolbarBtn
            title="Einzug vergrößern (Tab)"
            onClick={() => {
              if (!editor?.chain().focus().sinkListItem("listItem").run()) {
                editor?.chain().focus().sinkListItem("taskItem").run();
              }
            }}
            disabled={uploadPct !== null}
          >
            →|
          </ToolbarBtn>
          <ToolbarBtn
            title="Einzug verkleinern (Shift+Tab)"
            onClick={() => {
              if (!editor?.chain().focus().liftListItem("listItem").run()) {
                editor?.chain().focus().liftListItem("taskItem").run();
              }
            }}
            disabled={uploadPct !== null}
          >
            |←
          </ToolbarBtn>
          <span className="mx-1 h-4 w-px bg-white/15" />
          <ToolbarBtn
            title="Datei anhängen (nicht im Fließtext)"
            onClick={() => fileRef.current?.click()}
            disabled={uploadPct !== null}
          >
            📎
          </ToolbarBtn>
          <input
            ref={fileRef}
            type="file"
            className="hidden"
            accept="image/*,.pdf,.doc,.docx,.txt,.png,.jpg,.jpeg,.webp,.gif"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void uploadAttachment(f);
            }}
          />
        </div>
      ) : null}

      {uploadPct !== null ? (
        <div
          className="rounded-lg border border-[#63eca9]/35 bg-[#63eca9]/10 px-3 py-2"
          role="status"
          aria-live="polite"
        >
          <div className="flex items-center justify-between gap-2 text-xs text-[#63eca9]">
            <span className="truncate">
              Upload: {uploadName ?? "Datei"}
              {uploadPct >= 100 ? " — fertig" : ` — ${uploadPct}%`}
            </span>
            <span className="shrink-0 tabular-nums">{uploadPct}%</span>
          </div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-black/40">
            <div
              className="h-full rounded-full bg-[#63eca9] transition-[width] duration-150"
              style={{ width: `${Math.max(4, uploadPct)}%` }}
            />
          </div>
        </div>
      ) : null}

      {uploadError ? (
        <p className="text-xs text-red-300">{uploadError}</p>
      ) : null}

      <div
        className={
          editing
            ? "rounded-lg border border-white/15 bg-black/35 px-3 py-2"
            : undefined
        }
      >
        <EditorContent editor={editor} />
      </div>

      <AttachmentsList
        files={localFiles}
        canRemove={editing}
        onRemove={(id) => setFiles(localFiles.filter((f) => f.id !== id))}
      />

      {editing ? (
        <p className="text-[10px] text-white/35">
          Paste = Screenshot im Text · 📎 = Anhang darunter · Tab = Einzug · nach
          Upload Speichern
        </p>
      ) : null}
    </div>
  );
}
