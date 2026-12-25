# @dronebundle/n8n-nodes-dronebundle

This is an n8n community node. It lets you use [DroneBundle](https://dronebundle.com) in your n8n workflows.

DroneBundle is software for drone teams: projects, jobs, pilots, flights, maps and airspace in one place.

[n8n](https://n8n.io/) is a [fair-code licensed](https://docs.n8n.io/sustainable-use-license/) workflow automation platform.

[Installation](#installation) · [Operations](#operations) · [Trigger](#trigger) · [Credentials](#credentials) · [Usage](#usage) · [Compatibility](#compatibility) · [Resources](#resources) · [Version history](#version-history)

## Installation

Follow the [installation guide](https://docs.n8n.io/integrations/community-nodes/installation/) in the n8n community nodes documentation. The package name is `@dronebundle/n8n-nodes-dronebundle`.

## Operations

| Resource    | Operations                                                                 |
| ----------- | -------------------------------------------------------------------------- |
| Airspace    | Check (free, no account or API key needed)                                 |
| Job         | Assign Pilots, Create, Delete, Get, Get Many, Unassign Pilots, Update       |
| Job Type    | Create, Delete, Get, Get Many, Update                                      |
| Project     | Archive, Create, Delete, Get, Get Many, Unarchive, Update                  |
| Team Member | Get, Get Many                                                              |

## Trigger

The DroneBundle Trigger starts a workflow when one of these happens:

- Project Created, Updated or Deleted
- Job Created, Updated or Deleted
- Job Type Created or Deleted
- Map Created, Ready, Failed or Cancelled

n8n registers the webhook in DroneBundle when you publish the workflow and removes it when you unpublish it. Every event is signed, and the trigger refuses events with a wrong signature.

Your n8n needs a public `https` address. On a self-hosted n8n, set `WEBHOOK_URL` to that address.

## Credentials

Airspace checks need no credentials. Everything else needs a DroneBundle API key, which comes with the Enterprise plan and the free trial.

1. In DroneBundle, open the API Keys page and [create a key](https://dronebundle.com/help/create-an-api-key). Pick **Full Access** to create or change anything and to use the trigger. A read-only key works for Get and Get Many.
2. In n8n, create a **DroneBundle API** credential and paste the key.
3. Leave **Base URL** as it is, unless you use the DroneBundle sandbox.

## Usage

### Create a job from a form or a CRM

1. Add a trigger, for example **n8n Form Trigger**.
2. Add **DroneBundle**, pick the resource **Job** and the operation **Create**.
3. Set **Add To**:
   - **Existing Project** adds the job to a project you already have.
   - **New Project With the Same Name** gives the job its own project. Use this if your workspace has Jobs only.
4. Map the name, job type and start date from the trigger.

Put the ID of the record in **External ID** to find the job again later.

### Tell the team when a map is ready

1. Add **DroneBundle Trigger** and pick the event **Map Ready**.
2. Add **Slack** or **Send Email** and use `{{ $json.data.name }}` in the message.

### Check the airspace before you assign a pilot

1. Add **DroneBundle Trigger** with the event **Job Created**.
2. Add **DroneBundle** with **Airspace** and **Check**, and map `{{ $json.data.latitude }}` and `{{ $json.data.longitude }}`.
3. Add an **If** node on `{{ $json.level }}`.

The answer is a planning aid. Check NOTAMs and the national authority before you fly, and credit DroneBundle or show the map link wherever you show the answer.

### Good to know

- **Your own statuses.** If your workspace has its own statuses, the list shows them. Jobs and projects from before you switched them on keep the built-in statuses, which are marked **Older Jobs** or **Older Projects** when you update one. In an expression, write the status in lowercase with underscores, for example `ready_to_fly`. Leave the status out and a new job gets the first one.
- **Dates.** A date with a time keeps the day you see in n8n. A UTC time that ends in `Z` is sent unchanged.
- **Clearing a field.** Under Update Fields, add End Date, External ID, LAANC Number, Capture Types or Weeks of the Month and leave it empty.
- **Events that arrive twice.** An event can be delivered more than once. Use `delivery_id` with the **Remove Duplicates** node if that matters.
- **Deleted items.** Delete events carry only the ID, in `data.id`.

## Compatibility

Tested with n8n 3.7.6.

## Resources

- [n8n community nodes documentation](https://docs.n8n.io/integrations/#community-nodes)
- [DroneBundle API documentation](https://dronebundle.com/docs)
- [DroneBundle Help Center](https://dronebundle.com/help)
- Questions: support@dronebundle.com

## Version history

See the [changelog](CHANGELOG.md).
