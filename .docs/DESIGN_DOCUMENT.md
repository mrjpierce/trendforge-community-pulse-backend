# Hypothesis
Supplying low-engagement users, a low-friction, easily digestible, and non-invasive route into high-engagement portions of the TrendForge platform will promote deeper and more frequent future engagement by reducing cognitive load and time required to orient.

# Proposal

## Summary
Community Pulse seeks to foster engagement by keeping users informed about topics on the TrendForge Platform. This goal is achieved through a promoted list of trending topics.
These trending Topics should be communicated to users without being overwhelming or invasive and should not be determinantal to the user's continued interaction the core flows of the platform.

## Assumptions
**The most benefit will be found at the lower end of the number of insights/trends presented to users.**
*The TrendForge Platform already provides a wide community of varying subject matter. A long list of trending topics would mimic existing functionality. It might also lead to analysis paralysis if provided too many choices. In addition, we want to drive users to the platform's best and most engaging content. For this we must have high-standards for the content we promote to assure engagement with the feature leads to the highest possibility of increased engagement.*
*In addition, bad user experiences (as in, no value added) early in the features production release process could deter future engagement before we have a chance to iterate. With an overpacked trend list we risk overexposure. Underexposure is not as risky.*

**Presentation should be core-user focused, simple and straightforward**
*Users come to interact and already ready to engage not to learn about the platform inner workings. Resisting the urge to over-communicate how the trending list is defined in early iterations, we favor clarity to our core-users. Leaking internal process is a distraction and one that builds in an ossification of the feature's requirements before we determine value. Once we have direction we can revisit exposing complimentary meta-data if it provides value.*

**Increased engagement of low-engagement users will provide more value over users already hyper-engaged**
*High-engagement user's most likely already have a preferred groups in which to spend their time. By nature of being high-engagement, they do not necessarily exhibit a problem we are seeking to solve with this feature although we hope we will see increases across the user-base.*

**Favoring recency and momentum over user-interaction volume to determine trends leads to more universally relevant topics being promoted**
*Recency is a good analog metric to relevancy. It allows for the trending list to respond quickly to big news.* 
*Focusing on volume could see topics dominate the trend list long after other user's have moved on due to hyper-engaged users. In addition, user-interaction does not always equate to sustained engagement nor does it give any indication to how "stale" the topic is for the majority of users.*
*Focusing on momentum allows us to send more traffic to places where engagement is picking-up or gaining traction. These situations are more likely encourage engagement from low-engagement users.*

**Trend list acceptable refresh frequency will initially sit somewhere between half an hour and 3 hours**
*Real-time (or near real-time) trends processing comes with increased complexity. User presentation would be more volatile and might require additional infrastructure to prevent that undue volatility being shown to the user. It would also atomize the effect a topic has being listed. We seek to drive users where engagement is building, keeping the same topic list allows us to compound its effects.* 
*On the other side of the spectrum, a stale topic list will be ignored or worse, point users to topics with already decreasing engagement. If a big news story breaks at 9, we want to drive users to the relevant topic as they take their lunch break and check the platform*

## Success and Failure Signals

**Success indicators**
- We seek a measurable increase in engagement among low-engagement users exposed to Community Pulse 
- Sustained increase in topic engagement both during and after a topic is referenced in Community Pulse
- No measurable decline in engagement with core platform flows
- Total engagement up overall

**Failure indicators**
- User interaction with Community Pulse not producing platform overall engagement (engagement is being redirected, not increased)
- Users exposed to Community Pulse spending less time on the core platform or engaging less
- Lack of engagement with the Community Pulse Feature
- Community Pulse incentivizing harmful conduct (such a brigading)

In the case of an abundance of failure indicators, the feature flag should be disabled until the feature can be iterated on or removed.

## MVP
The MVP should seek to answer the hypothesis with our proposed solution, mainly can we increase overall platform engagement by supplying low-engagement users with a trending list? 

**Summary**

The simplest MVP is a small Community pulse React component on the front end that serves a short capped list of trending topics. These topics would have a close 1 to 1 relationship with posts in the existing platform and would be curated manually by manipulating data in our DynamoDB table. We hide the component behind a feature flag on the back-end supplied by AWS AppConfig.

**Engagement Observability**

In order to make this experiment worth while and able to answer many of our questions we need enough observability to determine if the pulse list is interacted with and whether that interaction engenders more engagement. This engagement should be observed at multiple levels:

- User (did the user engage more, and for how long after)
- Topic (did the promoted topic experience more engagement, for how long after it was removed from the list?)
- Platform wide (was overall engagement affected. Increased engagement at the other two levels but none at the platform level points to us directing existing engagement, not promoting new engagement)

This implies we require some way of capturing user-activity. I would assume a community platform would already have this in place, but if not a simple event stream can be derived from a CDC pipe in most data-store technologies.

**Exclusions**

The MVP shouldn’t include personalization, complicated query tech like GraphQL, Machine Learning, event streams, real-time refreshing, or admin tools.

**Conclusion**

From this MVP we can quickly see if we have engagement and if in what direction that engagement is pointing.

During this phase we might experience some false positives/negatives because of our topic choice so it would make sense that as long as indicators show none to marginal benefit we can iterate at this state for a while. If for whatever reason our indication is that it is hindering engagement, we should be prepared to pause or roll back the feature meaning we should probably hide it behind a feature flag.

![AWS MVP](AWS%20MVP.png)

**Next steps**

Assuming positive engagement. Next steps would involve deriving the topic list from actual user engagement momentum and other factors and increasing observability through providing analytical meta-data downstream.

Seek to optimize by answering the following questions
- What is the sweet spot in the number of trends shown to users?
- What rules produce trends that achieve user-engagement?
- How do we communicate the trends list without being invasive?
- What is an acceptable refresh interval for the trend list?

## Technical Summary

**Favoring Off-the-Shelf Managed Serverless Services**

In the absence of data we quickly move to a state where data can be gathered. This points us to a "quick to market" migratable, scalable, and adaptable product. This directs us to managed serverless services with a minimal amount of custom code.

**Measurable Engagement Impact**

The feature should have proper observability into user engagement trends with not just the community pulse feature, but how interacting with community pulse affects user engagement with the platform as a whole. This requires either existing infrastructure be leveraged to gather this engagement data or a new data pipeline be created. The pre-existence of these systems affects the preliminary scope.

**Flexible Rules**

The feature needs to be amenable to iteration. We provide knobs to turn and levers to pull that allow us to respond to the incoming data quickly. Achieving this requires the aggregation of the trending topics be derived outside of code. Doing this early on allows for quicker iteration times not tied to deployments or code changes.

**Built to Scale**

Since we will have engagement data flowing quickly we can use this to give our design direction. The infrastructure will change as it evolves meaning we should make sure to abstract away implementation and decouple our services allowing us to swap technology without heavy-handed migration.

**Data Ownership**

Community Pulse does not own the post–topic relationship; it treats topic identifiers as opaque references supplied by the existing platform. This allows flexibility in how topics are derived in future iterations.

**Reliability**

Comunity Pulse is non-critical system and is sufficiently decoupled from the rest of the platform to treat all production incidents as being at the P3 level and below. In the case of the user-facing route in the API gateway (`/community-pulse`) returning anything, but a success code, we expect the failure to be invisible to the user and for the front-end compenent to be automatically hidden. The following non-standard alarms are recommended:

- (Lambda) CommunityPulseApi: Error Rate above 0, P4
- (Lambda) TrendingAggregator: Error Rate above 0, P3
- (Firehose) Engagement: Incoming Records @ 0 for the window of 1 hour, P3

**FinOps**

The majority of the costs are assumed to be predictable and stable. Mainly those related to the API Gateway, Lambda, and DynamoDB. At the current active user's scale we can expect each of these compoenets to cost ~$1-2 each per month and for costs to scale linearly as more users are added to the system with the total costs at 10x the users still being under $50/month. For recommended cost saving measures see the Financial section under Scalability.

![AWS Proposal](AWS%20Proposal.png)

## Pitfalls

**Machine Learning** 

At this stage of development it is unclear what value ML would provide to justify its complexity and maintenance cost. It stands to reason we can access the majority of value without ML, but ML might be used in some limited and well contained use-case to unlock extra value.
We would expect the main use of ML being to categorize like-posts and topics and promote the topic as a whole instead of individual posts. The infrastructure can be designed to allow this future enhancement without disrupting much of the event flow.

**Real-time high throughput streams**

While topic recency and the amount of engagement we can access by promoting that topic are assumed correlative, it can be safely assumed that benefit will have diminishing returns as we near-real time. We can access plenty of value while avoiding real-time complexity and financial cost for now. As we prove out where the value lies we can get closer to real-time as the system will allow and if we reach the edge of what the system is capable of is reached we can explore real-time aggregation.

**GraphQL**

While GraphQL has its place in a highly configurable query API or where massive amounts of data requires tuning as to not over or under serve, our current needs are the simple retrieval of a list that will be the same shape regardless of user. In the case Community Pulse will need to be a part of a larger GraphQL query from the existing platform we can proxy a resolver to make a call to the existing lambda in the short turn, and replace it with a federated graph in the long term.

**Containerized Microservices**

As our API is simple with expected burst-heavy usage and without the need state or heavy caching it is recommended we forgo the maintenance overhead of less-managed compute like Fargate or ECS. 

**Per-User Personalization**

While tempting to provide a robust solution that takes a user's interests and past engagement into account at this stage it is important to lock down easy value first before committing to complexity. Complexity requires proof that the taking on of its burden provides adequate value to offset the cost. The system is designed in such a way as to welcome this additional complication if we would like to explore it if the data points that way.

## Scalability
At the time of writing, TrendForge's community platform main offering sees 10,000 active users. At this level of throughput our rules for defining trending topics will work differently than at 10x. As we have observed upward trends in the active user count we must take into account scaling at both an infrastructure level, fin-ops level, as well as determining how our trending rules break as more activity is observed in the system.

Expected Key Behavior Deltas correlating with an increase in active users
- Increased community post count
- Increased variance in topic
- Shifting incentives promoting abuse (brigading, cliques, user manipulation, gaming the system, echo-chamber effects, bystander effect/apathy)
- Increased engagement extremes (Both larger AND smaller topics/communities)

### Infrastructure
The single largest point of load on the system will be the event ingest and subsequent aggregation. As active users increase, the number of posts increase, requiring the aggregation service to process more data. 

**Compute**

While Lambda should serve our needs well beyond the 10x increase in active users. ALthough if we are hitting the account wide concurrency limit (1000) we can easily swap out Lambda for AWS AppRunner using the API Gateway to switch traffic without downtime. Another, more heavy handed option would be AWS Fargate microservices which are still serverless, but more manually managed so we can expect an overhead cost for tooling and maintenance.

**Increasing Batch**

Although it may seem that short term pressure relief can be achieved by increasing the topic list refresh interval, it is unlikely the refresh interval will be short enough. Increasing batch sizing is our main lever here and we get it for free (no additional infrastructure or maintenance). Increasing batch size will increase throughput to a point and allow some in-code optimization during pre-processing.

**Event Streams**

Throughput should not be a problem at our scale, but if throughput does become a priority swapping Event Bridge out for AWS Kinesis enables auto-scaling

### Financial / FinOps

As we are using managed services we can expect the cost to be correlated with usage with no surprises, but as we scale there are a number of cost savings we can utilize.

**Edge Location Caching**

Placing CloudFront to cache at edge locations is an easy way to save on API Gateway costs. As our trending list will change infrequently there would be little detrimental effects to user experience.

**Replace Warehouse with ad-hoc analysis**

Like all serverless services, Athena can scale to zero for a no-cost idle time. If the data-analysts cannot make much use of the data we producing or if their queries remain simple, swapping out RedShift with Athena can save a healthy amount of money.

**Storage Tiering**

As our S3 cost grows implementing lifecycle rules and intelligent  tiering as well as looking at archival level storage tiers may prove cost efficient.

### Trending Rules Logic
Each user added to the system increases the system's chaos. A larger pool of active users creates larger variance in group power and relevancy. The community in its entirety has the possibility to become more atomized. 

**Community Cohesion vs Breadth**

It will need to be determined whether community cohesion or variety better drive engagement as well as deciding if which aligns with our company's vision and values.
This will direct how we understand Community Pulse in the future. A trending list has the potential to become a force for cohesion if that is to be desired. It can also be more personalized if breadth of topic is a more in-line goal.
As the per-user personalization route would most likely require more complexity and is more disparate from the MVP model, I suggest a cohesion promoting trending list model while we determine if the complexity is paid for by end-user value and business to feature alignment.
