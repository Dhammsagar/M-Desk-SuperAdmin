import { useState } from "react";
import { router } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Mail, Send } from "lucide-react-native";
import { qk, toApiError, usersApi } from "@/api";
import { AppBar, Banner, Body, Button, OptionSheet, PinnedBottomAction, Screen, SelectField, Text, TextField, toast } from "@/components";
import { roleDescription, roleLabel, ROLE_INFO } from "@/utils/text";
import { addUserErrors } from "./rules";

/**
 * E-09 Add user: name, work email, role. The account is created without a password and the person
 * gets a setup link by email (the admin never sees a password). E-10: back on the list with a toast;
 * "Add department" opens the new user. A failed email is reported and Resend is offered on the user.
 */
export default function AddUserScreen() {
  const qc = useQueryClient();
  const dir = useQuery({ queryKey: qk.directory, queryFn: usersApi.directory });
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<string | null>("OFFICER");
  const [picker, setPicker] = useState(false);
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const errors = addUserErrors({ name, email, role });
  const ok = Object.keys(errors).length === 0;

  const m = useMutation({
    mutationFn: () => usersApi.create({ name: name.trim(), email: email.trim().toLowerCase(), roleName: role! }),
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: qk.usersAll });
      router.back();
      toast.success(`Invite emailed to ${r.email}`, { label: "Add department", onPress: () => router.push(`/users/${r.id}`) });
    },
    onError: async (e) => {
      const err = toApiError(e);
      if (err.code === "INVITATION_EMAIL_FAILED") {
        // The account exists; only the email failed (it also shows in Alerts as Email delivery).
        await qc.invalidateQueries({ queryKey: qk.usersAll });
        const created = (await usersApi.directory().catch(() => null))?.users.find((u) => u.email === email.trim().toLowerCase());
        toast.error("Account created, but the setup email wasn't sent. Use Resend invite.");
        if (created) router.replace(`/users/${created.id}`);
        else router.back();
        return;
      }
      setError(err.status === 409 ? "An account with this email already exists." : err.message);
    },
  });

  const roles = (dir.data?.roles ?? ROLE_INFO.map((r) => r.role)).filter((r) => ROLE_INFO.some((x) => x.role === r));
  const order = ROLE_INFO.map((r) => r.role);

  return (
    <Screen>
      <AppBar title="Add user" close={() => router.back()} />
      <Body>
        <Text variant="caption">They get an email with a link to set their own password.</Text>
        {error ? (
          <Banner tone="red" testID="add-user-error">
            {error}
          </Banner>
        ) : null}
        <TextField
          label="Full name"
          required
          value={name}
          onChangeText={setName}
          autoCapitalize="words"
          error={touched ? errors.name : null}
          testID="new-name"
        />
        <TextField
          label="Work email"
          required
          icon={Mail}
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
          error={touched ? errors.email : null}
          testID="new-email"
        />
        <SelectField label="Role" required value={role ? roleLabel(role) : null} onPress={() => setPicker(true)} error={touched ? errors.role : null} />
        {role ? (
          <Banner tone="grey">
            <Text variant="caption">
              <Text variant="captionStrong">{roleLabel(role)}:</Text> {roleDescription(role)}
            </Text>
          </Banner>
        ) : null}
        <Text variant="caption">Departments are added afterwards on the user.</Text>
      </Body>
      <PinnedBottomAction>
        <Button
          label="Add user & send invite"
          icon={Send}
          onPress={() => (setTouched(true), ok && m.mutate())}
          loading={m.isPending}
          disabled={touched && !ok}
          style={{ flex: 1 }}
          testID="send-invite"
        />
      </PinnedBottomAction>
      <OptionSheet
        visible={picker}
        onClose={() => setPicker(false)}
        title="Role"
        value={role}
        options={[...roles]
          .sort((a, b) => order.indexOf(a) - order.indexOf(b))
          .map((r) => ({ value: r, label: roleLabel(r), description: roleDescription(r) }))}
        onSelect={(r) => (setRole(r), setPicker(false))}
      />
    </Screen>
  );
}
