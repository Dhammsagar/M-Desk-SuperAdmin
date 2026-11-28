import { useEffect, useState } from "react";
import { ScrollView, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { Image } from "expo-image";
import { useQuery } from "@tanstack/react-query";
import { Download, FileText, Lock } from "lucide-react-native";
import { documentsApi, errorMessage, http, qk } from "@/api";
import { authHeaders, fileUrl } from "@/api/files";
import { AppBar, Banner, Button, EmptyState, ErrorState, Screen, SkeletonList, Text } from "@/components";
import { colors, spacing } from "@/theme";
import { fileKind, isImage, isText } from "./common";
import { openVersion } from "./DocumentDetailScreen";

/**
 * In-app preview (G-03, OD-08). Images and text are fetched into memory and shown here: nothing is
 * written to storage (image cache off). Other types (PDF, Office) can't be rendered by the app yet: a
 * non-confidential file opens through the share sheet; a Confidential (L4) one stays on the web.
 */
export default function ViewerScreen() {
  const { id, version } = useLocalSearchParams<{ id: string; version?: string }>();
  const q = useQuery({ queryKey: qk.document(id), queryFn: () => documentsApi.detail(id) });
  const doc = q.data?.document;
  const v = doc?.versions.find((x) => String(x.version) === version) ?? doc?.versions[0];
  const l4 = doc?.confidentiality === "L4";
  const src = v ? fileUrl(`/documents/${id}/download`, { version: v.version }) : null;

  return (
    <Screen bg="#111827">
      <AppBar title={doc?.title ?? "Preview"} subtitle={v ? `v${v.version} · ${fileKind(v.mimeType)}` : undefined} back />
      {q.isLoading ? (
        <View style={{ padding: spacing.lg }}>
          <SkeletonList rows={2} />
        </View>
      ) : !doc || !v ? (
        <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />
      ) : isImage(v.mimeType) ? (
        <Image source={{ uri: src!, headers: authHeaders() }} cachePolicy="none" contentFit="contain" style={{ flex: 1 }} accessibilityLabel={doc.title} />
      ) : isText(v.mimeType) ? (
        <TextPreview url={`/documents/${id}/download?version=${v.version}`} />
      ) : (
        <View style={{ flex: 1, backgroundColor: colors.canvas }}>
          <EmptyState
            icon={l4 ? Lock : FileText}
            tone={l4 ? "red" : "grey"}
            title={`${fileKind(v.mimeType)} preview isn't available in the app yet`}
            message={
              l4
                ? "Confidential (L4) files are never saved to this phone, so this one can't be handed to another app. Open it on the web."
                : "Open it with another app on this phone. The file is removed from the app's cache afterwards."
            }
            action={!l4 ? <Button label="Open with…" icon={Download} onPress={() => openVersion(doc, v, "download")} /> : undefined}
          />
        </View>
      )}
      {l4 ? (
        <View style={{ padding: spacing.md, backgroundColor: colors.dangerBg }}>
          <Text variant="caption" color={colors.dangerDark} center>
            Confidential (L4) · view only · screenshots blocked
          </Text>
        </View>
      ) : null}
    </Screen>
  );
}

function TextPreview({ url }: { url: string }) {
  const [text, setText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    http
      .get<string>(url, { responseType: "text", transformResponse: (x) => x })
      .then((r) => live && setText(String(r.data).slice(0, 200_000)))
      .catch((e) => live && setError(errorMessage(e)));
    return () => {
      live = false;
    };
  }, [url]);
  if (error) return <Banner tone="red">{error}</Banner>;
  if (text === null) return <SkeletonList rows={3} />;
  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.surface }} contentContainerStyle={{ padding: spacing.lg }}>
      <Text variant="mono" selectable={false}>
        {text}
      </Text>
    </ScrollView>
  );
}
