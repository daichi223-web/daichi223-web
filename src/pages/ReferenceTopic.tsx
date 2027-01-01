import { Navigate, useParams, useSearchParams } from "react-router-dom";
import { explainUrl, safeDojoBackPath } from "@/lib/returnTo";

/** 旧・文法リファレンスの解説ページ。解説は単元ページにまとめた（2026-12-27）。古いリンク・ブックマークを単元ページの解説へ移す */
export default function ReferenceTopic() {
  const { topicId = "" } = useParams();
  const [searchParams] = useSearchParams();
  return <Navigate to={explainUrl(topicId, safeDojoBackPath(searchParams.get("back")))} replace />;
}
