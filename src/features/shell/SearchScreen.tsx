import { useEffect, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { Building2, Clock, FileText, ListChecks } from "lucide-react-native";
import { create } from "zustand";
import { errorMessage, qk, search } from "@/api";
import {
  AppBar,
  Avatar,
  Card,
  ConfidentialityChip,
  EmptyState,
  ErrorState,
  IconTile,
  ListRow,
  Screen,
  SearchField,
  SectionHeader,
  SkeletonList,
  StatusPill,
  TabChips,
  Text,
} from "@/components";
import { onWipe } from "@/features/auth/controller";
import { useSession } from "@/store/session";
import { colors, spacing } from "@/theme";
import { roleLabel } from "@/utils/text";

/** Recent searches: this session only, in memory (B-09 rule). Cleared with the app. */
const useRecent = create<{ items: string[]; add: (q: string) => void }>((set) => ({
  items: [],
  add: (q) => set((s) => ({ items: [q, ...s.items.filter((x) => x !== q)].slice(0, 6) })),
}));
onWipe(() => useRecent.setState({ items: [] }));

type Tab = "all" | "documents" | "users" | "workflows" | "departments";

function useDebounced(value: string, ms = 350) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

/**
 * B-09: documents, users, workflows, departments, grouped, with counts per tab. Everything listed was
 * sent by the server to this viewer (L4 titles only with named access). See api/search.ts (G-05).
 */
export default function SearchScreen() {
  const [q, setQ] = useState("");
  const [tab, setTab] = useState<Tab>("all");
  const term = useDebounced(q.trim());
  const departments = useSession((s) => s.departments);
  const recent = useRecent();
  const res = useQuery({ queryKey: qk.search(term), queryFn: () => search(term, departments), enabled: term.length >= 2 });

  useEffect(() => {
    if (term.length >= 2 && res.isSuccess) recent.add(term);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [term, res.isSuccess]);

  const d = res.data;
  const counts = {
    documents: d?.documents.length ?? 0,
    users: d?.users.length ?? 0,
    workflows: d?.workflows.length ?? 0,
    departments: d?.departments.length ?? 0,
  };
  const total = counts.documents + counts.users + counts.workflows + counts.departments;
  const show = (t: Tab) => tab === "all" || tab === t;

  return (
    <Screen>
      <AppBar title="Search" close={() => router.back()} />
      <View style={{ padding: spacing.lg, paddingBottom: spacing.sm, backgroundColor: colors.surface }}>
        <SearchField value={q} onChangeText={setQ} placeholder="Documents, people, requests, departments" autoFocus testID="search-input" />
      </View>
      {term.length >= 2 && d ? (
        <View style={{ backgroundColor: colors.surface, paddingBottom: spacing.sm }}>
          <TabChips<Tab>
            value={tab}
            onChange={setTab}
            options={[
              { value: "all", label: "All", count: total },
              { value: "documents", label: "Documents", count: counts.documents },
              { value: "users", label: "Users", count: counts.users },
              { value: "workflows", label: "Workflows", count: counts.workflows },
              { value: "departments", label: "Departments", count: counts.departments },
            ]}
          />
        </View>
      ) : null}
      <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        {term.length < 2 ? (
          recent.items.length ? (
            <>
              <SectionHeader title="Recent searches" caps />
              <Card padded={false}>
                {recent.items.map((r, i) => (
                  <ListRow
                    key={r}
                    title={r}
                    left={<Clock size={16} color={colors.muted} />}
                    onPress={() => setQ(r)}
                    last={i === recent.items.length - 1}
                    chevron={false}
                  />
                ))}
              </Card>
              <Text variant="caption">Kept on this phone only until the app closes.</Text>
            </>
          ) : (
            <Text variant="caption" center style={{ marginTop: 24 }}>
              Type at least 2 letters.
            </Text>
          )
        ) : res.isLoading ? (
          <SkeletonList rows={4} />
        ) : res.isError ? (
          <ErrorState message={errorMessage(res.error)} onRetry={() => res.refetch()} />
        ) : total === 0 ? (
          <EmptyState tone="grey" title="No results" message={`Nothing you can open matches “${term}”.`} />
        ) : (
          <>
            {show("documents") && counts.documents ? (
              <>
                <SectionHeader title="Documents" caps />
                <Card padded={false}>
                  {d!.documents.map((doc, i) => (
                    <ListRow
                      key={doc.id}
                      title={doc.title}
                      subtitle={doc.department?.name}
                      left={<IconTile icon={FileText} size={36} />}
                      right={<ConfidentialityChip level={doc.confidentiality} />}
                      onPress={() => router.push(`/documents/${doc.id}`)}
                      last={i === counts.documents - 1}
                    />
                  ))}
                </Card>
              </>
            ) : null}
            {show("workflows") && counts.workflows ? (
              <>
                <SectionHeader title="Workflows" caps />
                <Card padded={false}>
                  {d!.workflows.map((w, i) => (
                    <ListRow
                      key={w.id}
                      title={`${w.definition.name} · ${w.title}`}
                      subtitle={`Raised by ${w.requester.name}`}
                      left={<IconTile icon={ListChecks} size={36} />}
                      right={<StatusPill status={w.status} />}
                      onPress={() => router.push(`/workflows/${w.id}`)}
                      last={i === counts.workflows - 1}
                    />
                  ))}
                </Card>
              </>
            ) : null}
            {show("users") && counts.users ? (
              <>
                <SectionHeader title="Users" caps />
                <Card padded={false}>
                  {d!.users.map((u, i) => (
                    <ListRow
                      key={u.id}
                      title={u.name}
                      subtitle={`${roleLabel(u.role)} · ${u.email}`}
                      left={<Avatar name={u.name} size={36} />}
                      onPress={() => router.push(`/users/${u.id}`)}
                      last={i === counts.users - 1}
                    />
                  ))}
                </Card>
              </>
            ) : null}
            {show("departments") && counts.departments ? (
              <>
                <SectionHeader title="Departments" caps />
                <Card padded={false}>
                  {d!.departments.map((dep, i) => (
                    <ListRow
                      key={dep.id}
                      title={dep.name}
                      left={<IconTile icon={Building2} size={36} />}
                      onPress={() => router.push(`/departments/${dep.id}`)}
                      last={i === counts.departments - 1}
                    />
                  ))}
                </Card>
              </>
            ) : null}
          </>
        )}
        <Pressable style={{ height: 1 }} />
      </ScrollView>
    </Screen>
  );
}
