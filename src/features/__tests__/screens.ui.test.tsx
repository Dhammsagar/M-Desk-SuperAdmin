import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { http as mswHttp, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { http as apiHttp } from "@/api/client";

// Screens rendered with React Native Testing Library; the API is mocked with MSW (axios uses its
// Node HTTP adapter here so MSW can intercept it).
jest.mock("@/api/files", () => ({ clearFileCache: jest.fn(), downloadAndShare: jest.fn() }));
jest.mock("expo-file-system", () => ({}));

import SignInScreen from "@/features/auth/SignInScreen";
import SetPasswordScreen from "@/features/auth/SetPasswordScreen";
import { ConfirmSheet } from "@/components";
import { useSession } from "@/store/session";

const BASE = "http://api.test/api";
const server = setupServer();
beforeAll(() => {
  apiHttp.defaults.adapter = "http";
  server.listen({ onUnhandledRequest: "error" });
});
afterEach(() => server.resetHandlers());
afterAll(() => server.close());
beforeEach(() => useSession.getState().reset({ phase: "signedOut" }));

describe("A-02 / A-04 sign in", () => {
  it("shows one generic message for a wrong password and clears the field", async () => {
    server.use(
      mswHttp.post(`${BASE}/auth/login`, () =>
        HttpResponse.json(
          { code: "FORBIDDEN", detail: "Invalid email or password", error: { code: "FORBIDDEN", message: "Invalid email or password" } },
          { status: 403 },
        ),
      ),
    );
    await render(<SignInScreen />);
    await fireEvent.changeText(screen.getByTestId("email"), "sanjay.mohapatra@manikstu.local");
    await fireEvent.changeText(screen.getByTestId("password"), "wrongpass1");
    await fireEvent.press(screen.getByTestId("sign-in"));
    expect(await screen.findByText("Email or password is wrong.")).toBeTruthy();
    expect(screen.getByTestId("password").props.value).toBe("");
    expect(useSession.getState().phase).toBe("signedOut");
  });

  it("keeps Sign in disabled until an email and password are entered", async () => {
    await render(<SignInScreen />);
    expect(screen.getByTestId("sign-in").props.accessibilityState.disabled).toBe(true);
    await fireEvent.changeText(screen.getByTestId("email"), "sa@manikstu.local");
    await fireEvent.changeText(screen.getByTestId("password"), "x");
    expect(screen.getByTestId("sign-in").props.accessibilityState.disabled).toBe(false);
  });

  it("fills the last email used on this phone", async () => {
    useSession.getState().set({ lastEmail: "sa@manikstu.local" });
    await render(<SignInScreen />);
    expect(screen.getByTestId("email").props.value).toBe("sa@manikstu.local");
  });
});

describe("A-07 set a new password", () => {
  it("ticks rules live and keeps Save disabled until all pass and confirm matches", async () => {
    await render(<SetPasswordScreen />);
    const save = () => screen.getByTestId("save-password").props.accessibilityState.disabled;
    await fireEvent.changeText(screen.getByTestId("current-password"), "ChangeMe!123");
    await fireEvent.changeText(screen.getByTestId("new-password"), "short");
    expect(screen.getByTestId("rule-length-no")).toBeTruthy();
    expect(screen.getByTestId("rule-digit-no")).toBeTruthy();
    expect(save()).toBe(true);
    await fireEvent.changeText(screen.getByTestId("new-password"), "Mdesk2026");
    expect(screen.getByTestId("rule-length-ok")).toBeTruthy();
    expect(screen.getByTestId("rule-digit-ok")).toBeTruthy();
    expect(save()).toBe(true); // confirm empty
    await fireEvent.changeText(screen.getByTestId("confirm-password"), "Mdesk2026");
    expect(save()).toBe(false);
  });

  it("refuses the old password as the new one", async () => {
    await render(<SetPasswordScreen />);
    await fireEvent.changeText(screen.getByTestId("current-password"), "ChangeMe123");
    await fireEvent.changeText(screen.getByTestId("new-password"), "ChangeMe123");
    await fireEvent.changeText(screen.getByTestId("confirm-password"), "ChangeMe123");
    expect(screen.getByTestId("rule-notOld-no")).toBeTruthy();
    expect(screen.getByTestId("save-password").props.accessibilityState.disabled).toBe(true);
  });
});

describe("Confirm sheets (E-13 … E-15 pattern)", () => {
  it("names the person and effect, and shows a server refusal in red inside the sheet", async () => {
    const onConfirm = jest.fn();
    await render(
      <ConfirmSheet
        visible
        onClose={jest.fn()}
        onConfirm={onConfirm}
        title="Revoke permission?"
        message="Priyanka Jena loses View on Finance & Accounts straight away."
        confirmLabel="Revoke"
        error="Only the grantor or Super Admin can revoke this grant"
      />,
    );
    expect(screen.getByText("Revoke permission?")).toBeTruthy();
    expect(screen.getByText(/Priyanka Jena loses View/)).toBeTruthy();
    expect(screen.getByTestId("sheet-error")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("confirm-button"));
    await waitFor(() => expect(onConfirm).toHaveBeenCalled());
  });
});
