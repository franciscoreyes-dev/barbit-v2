// Common contract for the booking service. Implemented by the demo workstream.
export async function sendConfirmation(_phone:string, _start:Date, _timezone:string):Promise<void> {
  throw new Error('Notification transport unavailable')
}
