import "./sheet.css";
import {
  BaseColorsPage,
  Cover,
  FormPage,
  LineColorsPage,
  MapColorsPage,
  MotionPage,
  StatusPage,
  TypographyPage,
} from "./pages-foundations";
import {
  ButtonsPage,
  CompanionPage,
  FeedbackPage,
  IconsPage,
  InputsPage,
  MapPage,
  RowsPage,
  SurfacesPage,
} from "./pages-components";
import { ContextPage, RulesPage } from "./pages-context";

const TOTAL = 18;

export function App() {
  return (
    <main>
      <Cover total={TOTAL} />
      <BaseColorsPage n={2} total={TOTAL} />
      <StatusPage n={3} total={TOTAL} />
      <LineColorsPage n={4} total={TOTAL} />
      <MapColorsPage n={5} total={TOTAL} />
      <TypographyPage n={6} total={TOTAL} />
      <FormPage n={7} total={TOTAL} />
      <MotionPage n={8} total={TOTAL} />
      <ButtonsPage n={9} total={TOTAL} />
      <InputsPage n={10} total={TOTAL} />
      <FeedbackPage n={11} total={TOTAL} />
      <RowsPage n={12} total={TOTAL} />
      <SurfacesPage n={13} total={TOTAL} />
      <MapPage n={14} total={TOTAL} />
      <CompanionPage n={15} total={TOTAL} />
      <IconsPage n={16} total={TOTAL} />
      <ContextPage n={17} total={TOTAL} />
      <RulesPage n={18} total={TOTAL} />
    </main>
  );
}
