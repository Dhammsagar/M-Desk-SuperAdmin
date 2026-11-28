import { useState } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Send } from "lucide-react-native";
import { errorMessage, qk, workflowsApi } from "@/api";
import {
  AppBar,
  Banner,
  Body,
  Button,
  Card,
  DecisionTag,
  ErrorState,
  PinnedBottomAction,
  Screen,
  SkeletonList,
  Text,
  TextField,
  Timeline,
  toast,
} from "@/components";
import { useSession } from "@/store/session";
import { colors, spacing } from "@/theme";
import { formatLakh, parseINR, typeINR } from "@/utils/format";
import { roleLabel } from "@/utils/text";
import { isMoneyType, raiseErrors, resolveStep } from "./rules";

/**
 * F-07: subject, ₹ amount (money types only, > 0) and a preview of the chain the request will
 * follow, from the placeholder tiers and labelled as such (OD-05). The server re-checks everything.
 */
export default function RaiseScreen() {
  const { key } = useLocalSearchParams<{ key: string }>();
  const qc = useQueryClient();
  const depts = useSession((s) => s.departments);
  const q = useQuery({ queryKey: qk.desk, queryFn: workflowsApi.desk });
  const def = q.data?.definitions.find((d) => d.key === key) ?? null;
  const [subject, setSubject] = useState("");
  const [amountText, setAmountText] = useState("");
  const [touched, setTouched] = useState(false);
  const amount = parseINR(amountText);
  const errors = raiseErrors(def, subject, amount);
  const money = def ? isMoneyType(def.key) : false;

  const m = useMutation({
    mutationFn: () => workflowsApi.start({ key: def!.key, title: subject.trim(), ...(money ? { amount: amount! } : {}) }),
    onSuccess: async (r) => {
      toast.success("Request raised. Approvers were notified.");
      await qc.invalidateQueries({ queryKey: qk.desk });
      router.replace(`/workflows/${r.instance.id}`);
    },
  });

  if (q.isLoading)
    return (
      <Screen>
        <AppBar title="Raise a request" close={() => router.back()} />
        <Body>
          <SkeletonList />
        </Body>
      </Screen>
    );
  if (!def)
    return (
      <Screen>
        <AppBar title="Raise a request" close={() => router.back()} />
        <ErrorState message={q.isError ? errorMessage(q.error) : "That request type isn't available."} onRetry={() => router.back()} />
      </Screen>
    );

  const deptName = (slug: string | null) => (slug ? (depts.find((d) => d.slug === slug)?.name ?? slug) : "Your department");
  const preview = def.steps.map((s) => {
    const r = resolveStep(s, money ? amount : null);
    return {
      title: `${roleLabel(r.role)} · ${deptName(r.dept)}`,
      caption: r.tierUpTo !== null ? `≤ ${formatLakh(r.tierUpTo)} tier` : s.name,
      state: "todo" as const,
    };
  });

  return (
    <Screen>
      <AppBar title={def.name.split(" →")[0]} close={() => router.back()} />
      <Body>
        {m.isError ? (
          <Banner tone="red" testID="raise-error">
            {errorMessage(m.error)}
          </Banner>
        ) : null}
        <TextField
          label="Subject"
          required
          value={subject}
          onChangeText={setSubject}
          error={touched ? errors.subject : null}
          placeholder="e.g. Laptops for MIS team (4)"
          testID="raise-subject"
        />
        {money ? (
          <TextField
            label="Amount (₹)"
            required
            prefix="₹"
            value={amountText}
            onChangeText={(t) => setAmountText(typeINR(t))}
            keyboardType="number-pad"
            error={touched ? errors.amount : null}
            helper="Whole rupees"
            testID="raise-amount"
          />
        ) : null}
        <Card style={{ backgroundColor: colors.primary50, borderColor: "#BBE5CB", gap: spacing.sm }}>
          <Text variant="overline" color={colors.primary700}>
            THIS REQUEST WILL GO TO
          </Text>
          <Timeline items={preview} />
          <View style={{ flexDirection: "row", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
            <Text variant="caption">Placeholder tiers until the DoA matrix is decided.</Text>
            <DecisionTag id="OD-05" />
          </View>
        </Card>
        <Text variant="caption">
          SLA {def.slaDays} working day{def.slaDays === 1 ? "" : "s"}. The preview is guidance; the server decides the chain.
        </Text>
      </Body>
      <PinnedBottomAction>
        <Button
          label="Raise request"
          icon={Send}
          onPress={() => (setTouched(true), Object.keys(errors).length === 0 && m.mutate())}
          loading={m.isPending}
          style={{ flex: 1 }}
          testID="raise-submit"
        />
      </PinnedBottomAction>
    </Screen>
  );
}
