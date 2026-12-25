import type { ComponentType } from "react";
import "./sheet.css";
import { PAGE_META, TOTAL_PAGES } from "./lib/pages";
import {
  BaseColorsPage,
  Cover,
  FormPage,
  IconsPage,
  LineColorsPage,
  MapColorsPage,
  MotionPage,
  StatusPage,
  TypographyPage,
} from "./pages-foundations";
import {
  CompanionPage,
  DataFlowPage,
  DeparturesPage,
  DetailPage,
  FaresPage,
  MapPage,
  MessagesPage,
  PwaPage,
  ResultsListPage,
  ResultsRowPage,
  SearchFieldPage,
  SearchMaskPage,
  ShellPage,
  SurfacesPage,
} from "./pages-modules";
import {
  FlowCancelPage,
  FlowDelayPage,
  FlowSearchPage,
  FlowThemePage,
} from "./pages-flows";
import { IndexPage, RulesPage } from "./pages-reference";

type PageProps = { n: number; total: number };

const COMPONENTS: Record<string, ComponentType<PageProps>> = {
  cover: Cover,
  "colors-base": BaseColorsPage,
  "colors-status": StatusPage,
  "colors-lines": LineColorsPage,
  "colors-map": MapColorsPage,
  type: TypographyPage,
  form: FormPage,
  motion: MotionPage,
  icons: IconsPage,
  shell: ShellPage,
  surfaces: SurfacesPage,
  "search-field": SearchFieldPage,
  "search-mask": SearchMaskPage,
  "results-row": ResultsRowPage,
  "results-list": ResultsListPage,
  detail: DetailPage,
  departures: DeparturesPage,
  messages: MessagesPage,
  map: MapPage,
  companion: CompanionPage,
  fares: FaresPage,
  pwa: PwaPage,
  "data-flow": DataFlowPage,
  "flow-search": FlowSearchPage,
  "flow-delay": FlowDelayPage,
  "flow-cancel": FlowCancelPage,
  "flow-theme": FlowThemePage,
  rules: RulesPage,
  index: IndexPage,
};

export function App() {
  return (
    <main>
      {PAGE_META.map((meta, index) => {
        const Component = COMPONENTS[meta.id];
        if (!Component) throw new Error(`Keine Komponente für Seite ${meta.id}`);
        return <Component key={meta.id} n={index + 1} total={TOTAL_PAGES} />;
      })}
    </main>
  );
}
