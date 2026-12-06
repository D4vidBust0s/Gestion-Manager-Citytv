/* COMPONENTS */
import BaseOperations2 from "../../Components/Body-Section/Bases/BaseOperations2";
import UsersContent from "./UsersContent";

export default function Users() {
  return (
    <div className="mainContainer">
      <BaseOperations2 titulo="Users" content={<UsersContent />} />
    </div>
  );
}
