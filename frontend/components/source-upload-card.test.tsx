// @vitest-environment jsdom
import { cleanup, render, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { SourceInfo } from "../lib/api-types";
import { LocaleProvider } from "./locale-provider";

// Mock the config boundary first (required before api-client loads)
vi.mock("../lib/config", () => ({ API_URL: "http://api.test" }));
// Mock the upload service with a factory so vitest does not auto-import the real module
vi.mock("../lib/services/upload-service", () => ({
  uploadSourceFile: vi.fn(),
}));

// Import after mocks are set up
import { uploadSourceFile } from "../lib/services/upload-service";
import { SourceUploadCard } from "./source-upload-card";

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

const SOURCE: SourceInfo = {
  name: "excel",
  status: "ok",
  message: "",
  lastFetch: null,
};

const NOW = Date.parse("2026-11-10T12:00:00Z");

function renderCard(onUploaded = vi.fn()) {
  return render(
    <LocaleProvider>
      <SourceUploadCard source={SOURCE} recordCount={42} now={NOW} onUploaded={onUploaded} />
    </LocaleProvider>,
  );
}

describe("SourceUploadCard", () => {
  it("should render an upload button", () => {
    renderCard();
    // The button is in the DOM
    const button = document.querySelector("button");
    expect(button).not.toBeNull();
  });

  it("should render a file input restricted to .xlsx", () => {
    renderCard();
    const input = document.querySelector<HTMLInputElement>("input[type=file]");
    expect(input).not.toBeNull();
    expect(input!.accept).toBe(".xlsx");
  });

  it("should show upload.progress during an in-flight upload", async () => {
    let settle: (v: Awaited<ReturnType<typeof uploadSourceFile>>) => void = () => {};
    vi.mocked(uploadSourceFile).mockReturnValue(
      new Promise((r) => {
        settle = r;
      }),
    );

    renderCard();
    const input = document.querySelector<HTMLInputElement>("input[type=file]")!;
    const file = new File(["data"], "test.xlsx", { type: "application/octet-stream" });
    await userEvent.upload(input, file);

    // The button text changes to the "uploading" label (fr: "Envoi en cours…")
    // and the button is disabled while the upload is in flight
    await waitFor(() => {
      const button = document.querySelector<HTMLButtonElement>("button");
      expect(button?.disabled).toBe(true);
    });

    // Settle to avoid unhandled promise warnings
    settle({
      ok: true,
      data: {
        source: "excel",
        filename: "tarifs_fournisseurs.xlsx",
        size_bytes: 4,
        timestamp: "2026-11-01T00:00:00Z",
      },
    });
  });

  it("should call onUploaded after a successful upload", async () => {
    vi.mocked(uploadSourceFile).mockResolvedValue({
      ok: true,
      data: {
        source: "excel",
        filename: "tarifs_fournisseurs.xlsx",
        size_bytes: 100,
        timestamp: "2026-11-01T00:00:00Z",
      },
    });
    const onUploaded = vi.fn();
    renderCard(onUploaded);

    const input = document.querySelector<HTMLInputElement>("input[type=file]")!;
    const file = new File(["data"], "test.xlsx", { type: "application/octet-stream" });
    await userEvent.upload(input, file);

    await waitFor(() => expect(onUploaded).toHaveBeenCalledOnce());
  });

  it("should show an error message on a 400 response", async () => {
    vi.mocked(uploadSourceFile).mockResolvedValue({
      ok: false,
      error: {
        kind: "http",
        status: 400,
        code: "source_invalid_extension",
        retryAfterSeconds: undefined,
        fallbackRules: [],
      },
    });
    renderCard();

    const input = document.querySelector<HTMLInputElement>("input[type=file]")!;
    const file = new File(["data"], "test.xlsx", { type: "application/octet-stream" });
    await userEvent.upload(input, file);

    // The aria-live region shows the error (fr: "Extension incorrecte. Attendu : .xlsx")
    await waitFor(() => {
      const statusEl = document.querySelector(".upload-status");
      expect(statusEl?.textContent?.trim()).not.toBe("");
    });
  });

  it("should call uploadSourceFile, not fetch() directly", async () => {
    vi.mocked(uploadSourceFile).mockResolvedValue({
      ok: true,
      data: {
        source: "excel",
        filename: "tarifs_fournisseurs.xlsx",
        size_bytes: 4,
        timestamp: "2026-11-01T00:00:00Z",
      },
    });
    const fetchSpy = vi.spyOn(global, "fetch");

    renderCard();
    const input = document.querySelector<HTMLInputElement>("input[type=file]")!;
    const file = new File(["data"], "test.xlsx", { type: "application/octet-stream" });
    await userEvent.upload(input, file);

    await waitFor(() => expect(vi.mocked(uploadSourceFile)).toHaveBeenCalledOnce());
    // The component must not call fetch() directly — it must go through uploadSourceFile
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
