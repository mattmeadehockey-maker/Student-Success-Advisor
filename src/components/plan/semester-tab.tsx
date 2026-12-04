import { EmptyBox } from "./empty-box";

/** This semester: where to push, protect and ease off. Filled in by later steps; empty states for now. */
export function SemesterTab() {
  return (
    <div className="space-y-6">
      <EmptyBox id="class-targets" title="Targets by class">
        Which classes to push, protect or ease off in will appear here.
      </EmptyBox>
      <EmptyBox id="recommendations" title="Recommendations">
        Personal recommendations for the semester will appear here.
      </EmptyBox>
    </div>
  );
}
