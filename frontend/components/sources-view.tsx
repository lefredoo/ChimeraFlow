"use client";

import { useCallback } from "react";

import { useNow } from "../hooks/use-now";
import { useResource } from "../hooks/use-resource";
import { fetchRecordCounts, fetchSources } from "../lib/services/sources-service";
import { ErrorNotice, LoadingNote, PageHeading } from "./feedback";
import { useI18n } from "./locale-provider";
import { SourceUploadCard } from "./source-upload-card";

export function SourcesView() {
  const { t } = useI18n();
  const sources = useResource(fetchSources);
  const counts = useResource(fetchRecordCounts);
  const now = useNow();

  // After upload: refresh both health status and record counts
  const refresh = useCallback(() => {
    sources.reload();
    counts.reload();
  }, [sources, counts]);

  return (
    <>
      <PageHeading title={t("sources.title")} lead={t("sources.lead")} />
      {sources.state.status === "loading" && <LoadingNote />}
      {sources.state.status === "failed" && (
        <ErrorNotice error={sources.state.error} onRetry={sources.reload} />
      )}
      {sources.state.status === "ready" && (
        <div className="card-stack">
          {sources.state.data.map((source) => (
            <SourceUploadCard
              key={source.name}
              source={source}
              recordCount={
                counts.state.status === "ready" ? counts.state.data[source.name] : undefined
              }
              now={now}
              onUploaded={refresh}
            />
          ))}
        </div>
      )}
    </>
  );
}
