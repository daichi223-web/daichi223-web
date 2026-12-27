import { Navigate, useSearchParams } from "react-router-dom";
import { DOJO_LIST_PATH } from "@/lib/kobun/dojoRange";

/** 旧・文法リファレンスの一覧。単元の一覧にまとめた（2026-12-27）。?cat= は、一覧でその分野を開くのに使う */
export default function ReferenceHome() {
  const [searchParams] = useSearchParams();
  const cat = searchParams.get("cat");
  return <Navigate to={`${DOJO_LIST_PATH}${cat ? `?cat=${encodeURIComponent(cat)}` : ""}#units`} replace />;
}
