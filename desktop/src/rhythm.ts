type Post = () => void
type Group = { posts:Post[], gaps:number[], due:number, expires:number }
const between = (min:number,max:number) => Math.round(min+Math.random()*(max-min))

export class Rhythm {
  private groups:Group[] = []
  private timer?:number
  private next = 0

  add(posts:Post[]) {
    if (!posts.length) return
    const now = Date.now()
    // Mix longer pauses with quick replies, keeping the original speaking order.
    const gaps = [between(9000,14000),between(7000,10000),between(2000,4500),between(2000,4500)]
    this.groups.push({posts:posts.slice(0,5),gaps:gaps.slice(0,posts.length-1),
      due:now+between(800,2000),expires:now+45000})
    // Drop the whole remaining thread, never just the setup for a reply.
    if (this.groups.length>5) this.groups.shift()
    this.schedule()
  }

  clear() {
    window.clearTimeout(this.timer)
    this.groups = []
    this.next = 0
  }

  private schedule() {
    window.clearTimeout(this.timer)
    const now = Date.now()
    this.groups = this.groups.filter(g=>g.posts.length && g.expires>now)
    if (!this.groups.length) return
    const group = this.groups.reduce((a,b)=>a.due<=b.due ? a : b)
    const due = Math.max(group.due,this.next)
    this.timer = window.setTimeout(()=>{
      const sent = Date.now()
      if (sent<group.expires) {
        const post = group.posts.shift()!
        // Space from actual delivery, including after a suspended window wakes.
        this.next = sent+between(1800,3200)
        if (group.posts.length) {
          const index = Math.floor(Math.random()*group.gaps.length)
          group.due = sent+group.gaps.splice(index,1)[0]
        }
        post()
      }
      this.schedule()
    },Math.max(0,due-now))
  }
}
