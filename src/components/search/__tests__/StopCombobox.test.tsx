import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StopCombobox } from "../StopCombobox";

vi.mock("@/hooks/useStops", () => ({
  useStops: (query: string, enabled: boolean) => ({
    data: enabled && query.trim().length >= 3 ? [{ id: "66000468", name: "Bozen, Bahnhof Bozen" }] : [],
    isFetching: false,
  }),
}));

function renderCombobox() {
  const client = new QueryClient();
  const onChange = vi.fn();
  render(
    <QueryClientProvider client={client}>
      <StopCombobox label="Start" placeholder="Gib deinen Startpunkt an" value={null} onChange={onChange} />
    </QueryClientProvider>,
  );
  return { onChange };
}

describe("StopCombobox", () => {
  beforeEach(() => window.localStorage.clear());

  it("does not query below three characters", async () => {
    renderCombobox();
    await userEvent.type(screen.getByRole("combobox"), "Bo");
    expect(screen.queryByText("Bozen, Bahnhof Bozen")).toBeNull();
  });

  it("shows suggestions from three characters", async () => {
    renderCombobox();
    await userEvent.type(screen.getByRole("combobox"), "Boz");
    await waitFor(() => expect(screen.getByText("Bozen, Bahnhof Bozen")).toBeInTheDocument());
  });

  it("selects with ArrowDown and Enter", async () => {
    const { onChange } = renderCombobox();
    const input = screen.getByRole("combobox");
    await userEvent.type(input, "Boz");
    await waitFor(() => expect(screen.getByText("Bozen, Bahnhof Bozen")).toBeInTheDocument());
    await userEvent.keyboard("{ArrowDown}{Enter}");
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ id: "66000468" }));
  });

  it("closes on Escape without clearing the text", async () => {
    renderCombobox();
    const input = screen.getByRole("combobox") as HTMLInputElement;
    await userEvent.type(input, "Boz");
    await waitFor(() => expect(screen.getByText("Bozen, Bahnhof Bozen")).toBeInTheDocument());
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByText("Bozen, Bahnhof Bozen")).toBeNull();
    expect(input.value).toBe("Boz");
  });
});
