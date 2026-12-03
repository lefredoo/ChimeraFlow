"use client";

import { useCallback, useRef, useState } from "react";

import type { SourceInfo, SourceName } from "../lib/api-types";
import type { MessageKey } from "../lib/i18n";
import { formatRelativeTime } from "../lib/format";
import { RECORD_COUNT_CAP } from "../lib/services/sources-service";
import { uploadSourceFile } from "../lib/services/upload-service";
import { SourceBadge } from "./badges";
import { StatusIcon } from "./icons";
import { useI18n } from "./locale-provider";

const DESCRIPTION_KEYS: Record<SourceName, MessageKey> = {
  excel: "sources.excel.description",
  access: "sources.access.description",
  whatsapp: "sources.whatsapp.description",
  momo: "sources.momo.description",
};

const STATUS_KEYS: Record<SourceInfo["status"], MessageKey> = {
  ok: "sourceStatus.ok",
  degraded: "sourceStatus.degraded",
  error: "sourceStatus.error",
};

const UPLOAD_HINT_KEYS: Record<SourceName, MessageKey> = {
  excel: "upload.hint.excel",
  access: "upload.hint.access",
  whatsapp: "upload.hint.whatsapp",
  momo: "upload.hint.momo",
};

const SOURCE_EXTENSIONS: Record<SourceName, string> = {
  excel: ".xlsx",
  access: ".mdb",
  whatsapp: ".txt",
  momo: ".csv",
};

type UploadState =
  | { status: "idle" }
  | { status: "uploading" }
  | { status: "success"; sizeBytes: number }
  | { status: "error"; messageKey: MessageKey; params?: Record<string, string | number> };

function formatFileSize(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

interface SourceUploadCardProps {
  source: SourceInfo;
  /** Records read from this source, or undefined when the count is not known. */
  recordCount: number | undefined;
  now: number;
  /** Called after a successful upload so the parent can refresh source health. */
  onUploaded: () => void;
}

/** Source health card extended with a file upload zone (button + drag-and-drop). */
export function SourceUploadCard({ source, recordCount, now, onUploaded }: Readonly<SourceUploadCardProps>) {
  const { t, tp, locale } = useI18n();
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploadState, setUploadState] = useState<UploadState>({ status: "idle" });
  const [isDragOver, setIsDragOver] = useState(false);

  const ext = SOURCE_EXTENSIONS[source.name];
  // Source label (e.g. "Excel", "WhatsApp") used in aria descriptions
  const sourceLabel = t((`source.${source.name}`) as MessageKey);

  const handleFile = useCallback(
    async (file: File) => {
      if (!file.name.toLowerCase().endsWith(ext)) {
        setUploadState({ status: "error", messageKey: "upload.error.extension", params: { ext } });
        return;
      }
      setUploadState({ status: "uploading" });
      const result = await uploadSourceFile(source.name, file);
      if (result.ok) {
        setUploadState({ status: "success", sizeBytes: result.data.size_bytes });
        onUploaded();
      } else {
        const err = result.error;
        if (err.kind === "network") {
          setUploadState({ status: "error", messageKey: "upload.error.network" });
        } else if (err.kind === "http") {
          if (err.code === "source_file_too_large" || err.status === 413) {
            setUploadState({ status: "error", messageKey: "upload.error.too_large" });
          } else if (err.code === "source_invalid_extension") {
            setUploadState({ status: "error", messageKey: "upload.error.extension", params: { ext } });
          } else {
            setUploadState({ status: "error", messageKey: "upload.error.generic" });
          }
        } else {
          setUploadState({ status: "error", messageKey: "upload.error.generic" });
        }
      }
    },
    [source.name, ext, onUploaded],
  );

  const onInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file !== undefined) {
        void handleFile(file);
      }
      // Reset so the same file can be re-selected after an error
      e.target.value = "";
    },
    [handleFile],
  );

  const onDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      setIsDragOver(false);
      const file = e.dataTransfer.files[0];
      if (file !== undefined) {
        void handleFile(file);
      }
    },
    [handleFile],
  );

  const lastFetch = source.lastFetch === null ? null : formatRelativeTime(source.lastFetch, now, locale);
  let countText = t("common.unknown");
  if (recordCount !== undefined) {
    countText =
      recordCount >= RECORD_COUNT_CAP
        ? t("sources.records.atLeast", { count: new Intl.NumberFormat(locale).format(RECORD_COUNT_CAP) })
        : tp("sources.records", recordCount);
  }

  const statusMessage =
    uploadState.status === "uploading"
      ? t("upload.progress")
      : uploadState.status === "success"
        ? t("upload.success", { size: formatFileSize(uploadState.sizeBytes) })
        : uploadState.status === "error"
          ? t(uploadState.messageKey, uploadState.params)
          : null;

  const uploading = uploadState.status === "uploading";

  return (
    <article
      className="source-card glass-panel"
      data-source={source.name}
      data-status={source.status}
      data-drag-over={isDragOver || undefined}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragOver(true);
      }}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={onDrop}
    >
      <SourceBadge source={source.name} />
      <p className="text-secondary source-card-description">{t(DESCRIPTION_KEYS[source.name])}</p>
      <p className="source-status" data-status={source.status}>
        <StatusIcon status={source.status} />
        {t(STATUS_KEYS[source.status])}
      </p>
      <dl className="meta-list">
        <div>
          <dt>{t("sources.recordsLabel")}</dt>
          <dd className="font-mono">{countText}</dd>
        </div>
        <div>
          <dt>{t("sources.lastFetch")}</dt>
          <dd>{lastFetch ?? t("sources.neverFetched")}</dd>
        </div>
      </dl>

      <div className="upload-zone">
        <p className="upload-hint">{t(UPLOAD_HINT_KEYS[source.name])}</p>
        {/* Hidden file input; the visible button triggers it */}
        <input
          id={`upload-${source.name}`}
          ref={inputRef}
          type="file"
          accept={ext}
          className="upload-input"
          aria-label={t("upload.aria.input", { ext, source: sourceLabel })}
          onChange={onInputChange}
          disabled={uploading}
        />
        <button
          type="button"
          className="button button-secondary"
          onClick={() => inputRef.current?.click()}
          disabled={uploading}
          aria-disabled={uploading}
        >
          {uploading ? t("upload.progress") : t("upload.button")}
        </button>
      </div>

      {/* Live region: announced to screen readers when upload state changes */}
      <p
        className={[
          "upload-status",
          uploadState.status === "error" ? "upload-status-error" : "",
          uploadState.status === "success" ? "upload-status-success" : "",
        ]
          .join(" ")
          .trim()}
        aria-live="polite"
        aria-label={t("upload.aria.status", { source: sourceLabel })}
      >
        {statusMessage ?? ""}
      </p>

      {isDragOver && (
        <div className="drop-overlay" aria-hidden="true">
          {t("upload.drop")}
        </div>
      )}
    </article>
  );
}
