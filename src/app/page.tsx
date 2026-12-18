import {redirect} from "next/navigation";

// The home page is the channel list.
export default function Home() {
    redirect('/channels')
}
