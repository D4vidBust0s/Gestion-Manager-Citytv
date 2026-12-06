import BaseOperations2 from "../../Components/Body-Section/Bases/BaseOperations2";
import SpecialRotationsContent from "./SpecialRotationsContent";

/**
 * Seguimiento de rotaciones especiales por grupo y año.
 * Es independiente de Rotations (la rotación operativa del planner).
 */
export default function SpecialRotations() {
  return (
    <div className="mainContainer">
      <BaseOperations2
        titulo="Special rotations"
        content={<SpecialRotationsContent />}
      />
    </div>
  );
}
