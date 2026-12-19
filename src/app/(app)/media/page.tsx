import { redirect } from "next/navigation";

// Video Studio is uit het menu gehaald: oude links gaan naar Content Studio.
export default function MediaPage() {
  redirect("/studio");
}
