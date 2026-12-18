import {Event, EventData, GiveawayTypeNone} from "@/app/entity/entities";
import {FC, useEffect, useState} from "react";
import {EventPlaceholdersComponent} from "@/app/break/[id]/eventPlaceholdersComponent";
import {WhatnotSoldEventPlaceholdersComponent} from "@/app/break/[id]/whatnotSoldEventPlaceholdersComponent";
import {getGiveawayType, isGiveaway} from "@/app/utils/whatnot_product";
import {Teams} from "@/app/common/teams";
import {mobTrace} from "@/app/common/mobTrace";

const Tabs = [
    'Events',
    'Whatnot Events'
]
const ManualPlaceholdersIndex = 0;
const WhatnotPlaceholdersIndex = 1;

interface EventPlaceholdersTabsProps {
    saveNewGiveawayCustomer: (value: string, type: number) => void,
    realEventPlaceholder: Event,
    updateRealEventPlaceholder: (event: Event) => void,
    resetRealEventPlaceholder: () => void,
    length: number,
    autoFill?: boolean,
    onAutoFill?: (teamName: string, customer: string, price: number) => void,
}

const WhatnotSoldEventName = 'new_event_event'
const WhatnotBreakOverviewEvent = 'break_overview_event'

interface WhatnotSoldEvent {
    price: number
    customer: string
    name: string
    traceId?: string
}

export const EventPlaceholdersTabsComponent: FC<EventPlaceholdersTabsProps> = (props) => {
    const [selectedTabIndex, setSelectedTabIndex] = useState(WhatnotPlaceholdersIndex)
    const [newEvent, setNewEvent] = useState<WhatnotSoldEvent | null>(null)
    const [whatnotEvents, setWhatnotEvents] = useState<EventData[]>([])
    const [events, setEvents] = useState<Event[]>([])
    const [id, setId] = useState(0)
    let emptyEvent: Event = {
        break_id: 0, customer: "", id: 0, index: 0, is_giveaway: false, note: "", price: 0, quantity: 0, team: "", giveaway_type: GiveawayTypeNone,
    }

    useEffect(() => {
        let emptyEvents: Event[] = []
        for (let i = 0; i < props.length; i++) {
            let event: Event = {...emptyEvent}
            event.id = i
            emptyEvents[i] = event
        }
        setEvents(emptyEvents)

    }, [props.length]);

    useEffect(() => {
        if (newEvent) {
            if (isGiveaway(newEvent.name)) {
                mobTrace('F4.match', 'OK', `"${newEvent.name}" classified as giveaway (type ${getGiveawayType(newEvent.name)}), customer ${newEvent.customer}`, undefined, newEvent.traceId)
                props.saveNewGiveawayCustomer(newEvent.customer, getGiveawayType(newEvent.name))
            } else {
                const matchedTeam = props.autoFill
                    ? Teams.find(t => newEvent.name.includes(t))
                    : undefined
                mobTrace('F4.match', 'OK', matchedTeam && props.onAutoFill
                    ? `"${newEvent.name}" matched team ${matchedTeam}, auto-fill to ${newEvent.customer} $${newEvent.price}`
                    : `"${newEvent.name}" not a giveaway, queued as manual Whatnot event (${props.autoFill ? 'no team name in title' : 'auto-fill off'})`,
                    undefined, newEvent.traceId)
                if (matchedTeam && props.onAutoFill) {
                    props.onAutoFill(matchedTeam, newEvent.customer, newEvent.price)
                } else {
                    setWhatnotEvents((old) => {
                        let newE = [...old]
                        let nextId = id
                        setId((old) => old + 1)
                        newE.push({customer: newEvent.customer, price: newEvent.price, id: nextId})
                        return newE
                    })
                }
            }
            setNewEvent(null)
        }
    }, [newEvent]);

    useEffect(() => {
        // @ts-ignore
        window.addEventListener(WhatnotSoldEventName, handleWhatnotSoldEvent);

        return () => {
            // @ts-ignore
            window.removeEventListener(WhatnotSoldEventName, handleWhatnotSoldEvent);
        }
    }, []);

    function handleWhatnotSoldEvent(e: CustomEvent) {
        const raw = e.detail.event
        // pick known fields only so the _mob trace envelope never reaches state/backend
        const newEvent: WhatnotSoldEvent = {price: raw.price, customer: raw.customer, name: raw.name, traceId: raw._mob?.id}
        setNewEvent(newEvent)
    }

    function deleteEvent(index: number) {
        setWhatnotEvents((old) => {
            let newE = [...old]
            newE.splice(index, 1)
            return newE
        })
    }

    function updateEvent(id: number, event: Event) {
        setEvents((old) => {
            let newE = [...old]
            let index = newE.findIndex(e => e.id == id)
            newE[index].customer = event.customer
            newE[index].price = event.price
            return newE
        })
    }

    return <div className='rounded rounded-3 border-primary border p-2'>
        <div className='d-flex flex-wrap gap-1 w-100p'>
            {Tabs.map((tabName, j) => <div key={j} className={`p-2 border border-dashed  ${selectedTabIndex == j ? 'bg-primary' : ''}`} onClick={_ => {
                props.resetRealEventPlaceholder()
                setSelectedTabIndex(j)
            }}>
                <strong>{tabName}</strong>
            </div>)}
        </div>
        {selectedTabIndex == ManualPlaceholdersIndex && <EventPlaceholdersComponent
            realEventPlaceholder={props.realEventPlaceholder}
            updateRealEventPlaceholder={props.updateRealEventPlaceholder}
            resetRealEventPlaceholder={props.resetRealEventPlaceholder}
            events={events}
            updateEvent={updateEvent}
        />}
        {selectedTabIndex == WhatnotPlaceholdersIndex && <WhatnotSoldEventPlaceholdersComponent
            realEventPlaceholder={props.realEventPlaceholder}
            updateRealEventPlaceholder={props.updateRealEventPlaceholder}
            resetRealEventPlaceholder={props.resetRealEventPlaceholder}
            events={whatnotEvents}
            deleteEvent={deleteEvent}
        />}
    </div>
}