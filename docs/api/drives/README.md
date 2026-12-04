# @hackbuild/drives

## Classes

### Chooser

Softmax with commitment and reactive latencies; every decision has a why.

#### Type Parameters

| Type Parameter |
| ------ |
| <a id="type-parameter-b"></a> `B` *extends* `string` |

#### Constructors

##### Constructor

```ts
new Chooser<B>(o): Chooser<B>;
```

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `o` | [`ChooserOptions`](#chooseroptions)\<`B`\> |

###### Returns

[`Chooser`](#chooser)\<`B`\>

#### Properties

| Property | Modifier | Type |
| ------ | ------ | ------ |
| <a id="property-inner"></a> `inner` | `readonly` | `Chooser` |
| <a id="property-options"></a> `options` | `readonly` | readonly `B`[] |

#### Accessors

##### current

###### Get Signature

```ts
get current(): B;
```

###### Returns

`B`

##### done

###### Get Signature

```ts
get done(): boolean;
```

###### Returns

`boolean`

##### dwellUntil

###### Get Signature

```ts
get dwellUntil(): number;
```

When the chooser samples again; setting it moves the next look.

###### Returns

`number`

###### Set Signature

```ts
set dwellUntil(t): void;
```

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `t` | `number` |

###### Returns

`void`

#### Methods

##### cancel()

```ts
cancel(): void;
```

Drops a pending switch; the current act holds.

###### Returns

`void`

##### configure()

```ts
configure(o): void;
```

Replaces the settings; the stream, options and state stay. Settings left out go back to their defaults.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `o` | [`ChooserConfig`](#chooserconfig) |

###### Returns

`void`

##### free()

```ts
free(): void;
```

Frees the wasm memory now, before the garbage collector would; the object is unusable after.

###### Returns

`void`

##### markDone()

```ts
markDone(): void;
```

The executor reports the current act finished.

###### Returns

`void`

##### set()

```ts
set(id, now): void;
```

Switches now (a cue, a command); the done flag resets and a new dwell is drawn.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `id` | `B` |
| `now` | `number` |

###### Returns

`void`

##### setTemperature()

```ts
setTemperature(t, commitment): void;
```

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `t` | `number` |
| `commitment` | `number` |

###### Returns

`void`

##### setWith()

```ts
setWith(
   rng, 
   id, 
   now
): void;
```

Switches now drawing the dwell from `rng`, a stream the host shares with its other systems.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `rng` | [`Rng`](#rng) |
| `id` | `B` |
| `now` | `number` |

###### Returns

`void`

##### update()

```ts
update(
   now, 
   utilities, 
   reactive?, 
   forced?
): Decision<B>;
```

One update. Options missing from `utilities` score 0.

###### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `now` | `number` | `undefined` |
| `utilities` | `Partial`\<`Record`\<`B`, `number`\>\> | `undefined` |
| `reactive?` | `Iterable`\<`B`\> | `[]` |
| `forced?` | `B` | `undefined` |

###### Returns

[`Decision`](#decision)\<`B`\>

##### updateWith()

```ts
updateWith(
   rng, 
   now, 
   utilities, 
   reactive?, 
   forced?
): Decision<B>;
```

`update` drawing from `rng` instead of the chooser's own stream, in the
order the sample, the dwell, then the latency. If `rng` throws, the
chooser is left as it was and the error is rethrown.

###### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `rng` | [`Rng`](#rng) | `undefined` |
| `now` | `number` | `undefined` |
| `utilities` | `Partial`\<`Record`\<`B`, `number`\>\> | `undefined` |
| `reactive?` | `Iterable`\<`B`\> | `[]` |
| `forced?` | `B` | `undefined` |

###### Returns

[`Decision`](#decision)\<`B`\>

***

### Completion

A completion flag bound to the goal it was raised for.

#### Type Parameters

| Type Parameter | Default type |
| ------ | ------ |
| <a id="type-parameter-g"></a> `G` | `string` |

#### Constructors

##### Constructor

```ts
new Completion<G>(): Completion<G>;
```

###### Returns

[`Completion`](#completion)\<`G`\>

#### Accessors

##### current

###### Get Signature

```ts
get current(): G | null;
```

###### Returns

`G` \| `null`

#### Methods

##### begin()

```ts
begin(goal, now): boolean;
```

A new goal: the flag resets. The same goal again while it is in
progress changes nothing; the same goal after it was done starts it
anew (walking to the bench a second time). Returns true when a task
started.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `goal` | `G` |
| `now` | `number` |

###### Returns

`boolean`

##### elapsed()

```ts
elapsed(now): number;
```

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `now` | `number` |

###### Returns

`number`

##### isDone()

```ts
isDone(goal): boolean;
```

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `goal` | `G` |

###### Returns

`boolean`

##### report()

```ts
report(goal): boolean;
```

Marks done only for the goal that is current; a late report for an old goal is dropped.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `goal` | `G` |

###### Returns

`boolean`

***

### CueLearner

Cue learning with associability, eligibility traces and decaying inhibition.

#### Type Parameters

| Type Parameter |
| ------ |
| <a id="type-parameter-a"></a> `A` *extends* `string` |

#### Constructors

##### Constructor

```ts
new CueLearner<A>(o): CueLearner<A>;
```

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `o` | [`LearnerOptions`](#learneroptions)\<`A`\> |

###### Returns

[`CueLearner`](#cuelearner)\<`A`\>

#### Properties

| Property | Modifier | Type |
| ------ | ------ | ------ |
| <a id="property-actions"></a> `actions` | `readonly` | readonly `A`[] |
| <a id="property-inner-1"></a> `inner` | `readonly` | `CueLearner` |

#### Methods

##### configure()

```ts
configure(o): void;
```

Replaces the settings; cues, weights and the trace stay. Settings left out go back to their defaults.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `o` | [`LearnerConfig`](#learnerconfig) |

###### Returns

`void`

##### decay()

```ts
decay(dt): void;
```

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `dt` | `number` |

###### Returns

`void`

##### ensureWith()

```ts
ensureWith(rng, cue): void;
```

Adds a cue when new, drawing its starting weights from `rng`, a stream the host shares with its other systems.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `rng` | [`Rng`](#rng) |
| `cue` | `string` |

###### Returns

`void`

##### free()

```ts
free(): void;
```

Frees the wasm memory now, before the garbage collector would; the object is unusable after.

###### Returns

`void`

##### load()

```ts
load(s): void;
```

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `s` | [`LearnerState`](#learnerstate)\<`A`\> |

###### Returns

`void`

##### markDone()

```ts
markDone(action, now): void;
```

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `action` | `A` |
| `now` | `number` |

###### Returns

`void`

##### offerTrick()

```ts
offerTrick(action, now): void;
```

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `action` | `A` |
| `now` | `number` |

###### Returns

`void`

##### prior()

```ts
prior(
   cue, 
   action, 
   wgt
): void;
```

Sets a prior: excitation `w` for a cue and action.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `cue` | `string` |
| `action` | `A` |
| `wgt` | `number` |

###### Returns

`void`

##### respond()

```ts
respond(
   cue, 
   now, 
   o?
): CueResponse<A>;
```

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `cue` | `string` |
| `now` | `number` |
| `o?` | \{ `distraction?`: `number`; `offerable?`: `A`[]; `trainability?`: `number`; `watched?`: `boolean`; \} |
| `o.distraction?` | `number` |
| `o.offerable?` | `A`[] |
| `o.trainability?` | `number` |
| `o.watched?` | `boolean` |

###### Returns

[`CueResponse`](#cueresponse)\<`A`\>

##### respondWith()

```ts
respondWith(
   rng, 
   cue, 
   now, 
   o?
): CueResponse<A>;
```

`respond` drawing from `rng`, in the order a new cue's weights, the refusal, one draw per action,
the offer coin and the offer, then the latency. If `rng` throws, the learner is left as it was.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `rng` | [`Rng`](#rng) |
| `cue` | `string` |
| `now` | `number` |
| `o?` | \{ `distraction?`: `number`; `offerable?`: `A`[]; `trainability?`: `number`; `watched?`: `boolean`; \} |
| `o.distraction?` | `number` |
| `o.offerable?` | `A`[] |
| `o.trainability?` | `number` |
| `o.watched?` | `boolean` |

###### Returns

[`CueResponse`](#cueresponse)\<`A`\>

##### reward()

```ts
reward(
   r, 
   now, 
   trainability?
): LearnerCredit<A> | null;
```

###### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `r` | `number` | `undefined` |
| `now` | `number` | `undefined` |
| `trainability?` | `number` | `0` |

###### Returns

[`LearnerCredit`](#learnercredit)\<`A`\> \| `null`

##### sampleOfferWith()

```ts
sampleOfferWith(rng, offerable?): A | null;
```

An act sampled from the offer history among `offerable` (default all), drawing from `rng`; null when none is allowed.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `rng` | [`Rng`](#rng) |
| `offerable?` | readonly `A`[] |

###### Returns

`A` \| `null`

##### setOffer()

```ts
setOffer(action, v): void;
```

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `action` | `A` |
| `v` | `number` |

###### Returns

`void`

##### toJSON()

```ts
toJSON(): LearnerState<A>;
```

Every cue's weights, inhibition and associability and every offer, read in one call.

###### Returns

[`LearnerState`](#learnerstate)\<`A`\>

##### value()

```ts
value(cue, action): number;
```

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `cue` | `string` |
| `action` | `A` |

###### Returns

`number`

***

### Drives

Drive reduction reward over named deficits (Keramati and Gutkin 2011).

#### Type Parameters

| Type Parameter |
| ------ |
| <a id="type-parameter-k"></a> `K` *extends* `string` |

#### Constructors

##### Constructor

```ts
new Drives<K>(weights, opts?): Drives<K>;
```

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `weights` | `Record`\<`K`, `number`\> |
| `opts?` | \{ `gain?`: `number`; `m?`: `number`; `n?`: `number`; \} |
| `opts.gain?` | `number` |
| `opts.m?` | `number` |
| `opts.n?` | `number` |

###### Returns

[`Drives`](#drives)\<`K`\>

#### Properties

| Property | Modifier | Type |
| ------ | ------ | ------ |
| <a id="property-inner-2"></a> `inner` | `readonly` | `Drives` |
| <a id="property-keys"></a> `keys` | `readonly` | `K`[] |

#### Accessors

##### values

###### Get Signature

```ts
get values(): Record<K, number>;
```

###### Returns

`Record`\<`K`, `number`\>

#### Methods

##### distance()

```ts
distance(state?): number;
```

The drive of a state, or of the current one.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `state?` | `Partial`\<`Record`\<`K`, `number`\>\> |

###### Returns

`number`

##### free()

```ts
free(): void;
```

Frees the wasm memory now, before the garbage collector would; the object is unusable after.

###### Returns

`void`

##### grow()

```ts
grow(dt, rates): void;
```

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `dt` | `number` |
| `rates` | `Partial`\<`Record`\<`K`, `number`\>\> |

###### Returns

`void`

##### rewardOf()

```ts
rewardOf(effect, scale?): number;
```

Reward of an act with this expected effect; reductions scaled by `scale`.

###### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `effect` | `Partial`\<`Record`\<`K`, `number`\>\> | `undefined` |
| `scale?` | `number` | `1` |

###### Returns

`number`

##### set()

```ts
set(values): void;
```

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `values` | `Partial`\<`Record`\<`K`, `number`\>\> |

###### Returns

`void`

##### setShape()

```ts
setShape(
   n, 
   m, 
   gain
): void;
```

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `n` | `number` |
| `m` | `number` |
| `gain` | `number` |

###### Returns

`void`

***

### GoalBoost

A goal set by a slow deliberation (a language model, a planner): adds a
bonus to one option's utility until it expires. Model agnostic.

#### Type Parameters

| Type Parameter |
| ------ |
| <a id="type-parameter-b-1"></a> `B` *extends* `string` |

#### Constructors

##### Constructor

```ts
new GoalBoost<B>(bonus?): GoalBoost<B>;
```

###### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `bonus?` | `number` | `0.35` |

###### Returns

[`GoalBoost`](#goalboost)\<`B`\>

#### Properties

| Property | Modifier | Type | Default value |
| ------ | ------ | ------ | ------ |
| <a id="property-bonus"></a> `bonus` | `readonly` | `number` | `0.35` |

#### Methods

##### apply()

```ts
apply(now, u): Partial<Record<B, number>>;
```

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `now` | `number` |
| `u` | `Partial`\<`Record`\<`B`, `number`\>\> |

###### Returns

`Partial`\<`Record`\<`B`, `number`\>\>

##### current()

```ts
current(now): 
  | {
  id: B;
  until: number;
  why: string;
}
  | null;
```

The goal in force at `now` (its act, when it expires, why), or null once it expired.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `now` | `number` |

###### Returns

  \| \{
  `id`: `B`;
  `until`: `number`;
  `why`: `string`;
\}
  \| `null`

##### set()

```ts
set(
   id, 
   now, 
   seconds, 
   why
): void;
```

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `id` | `B` |
| `now` | `number` |
| `seconds` | `number` |
| `why` | `string` |

###### Returns

`void`

***

### InferenceScheduler

Starts a heavy model call only after a minimum interval, optionally only while idle and inside a frame budget, one at a time.

#### Constructors

##### Constructor

```ts
new InferenceScheduler(opts): InferenceScheduler;
```

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `opts` | [`ScheduleOptions`](#scheduleoptions) |

###### Returns

[`InferenceScheduler`](#inferencescheduler)

#### Properties

| Property | Modifier | Type | Default value |
| ------ | ------ | ------ | ------ |
| <a id="property-calls"></a> `calls` | `public` | `number` | `0` |
| <a id="property-lastms"></a> `lastMs` | `public` | `number` | `0` |
| <a id="property-opts"></a> `opts` | `readonly` | [`ScheduleOptions`](#scheduleoptions) | `undefined` |
| <a id="property-skipped"></a> `skipped` | `public` | `number` | `0` |

#### Accessors

##### busy

###### Get Signature

```ts
get busy(): boolean;
```

###### Returns

`boolean`

##### smoothedFrameMs

###### Get Signature

```ts
get smoothedFrameMs(): number;
```

###### Returns

`number`

#### Methods

##### frame()

```ts
frame(ms): void;
```

Feeds one frame time in ms.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `ms` | `number` |

###### Returns

`void`

##### run()

```ts
run<T>(
   now, 
   idle, 
   fn, 
   clock?
): Promise<T | null>;
```

Runs `fn` when the state is ready; otherwise returns null without
calling it. `clock` measures the call in ms (inject performance.now).

###### Type Parameters

| Type Parameter |
| ------ |
| <a id="type-parameter-t"></a> `T` |

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `now` | `number` |
| `idle` | `boolean` |
| `fn` | () => `Promise`\<`T`\> |
| `clock?` | () => `number` |

###### Returns

`Promise`\<`T` \| `null`\>

##### state()

```ts
state(now, idle?): ScheduleState;
```

###### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `now` | `number` | `undefined` |
| `idle?` | `boolean` | `true` |

###### Returns

[`ScheduleState`](#schedulestate)

***

### LayerGate

Blocking layers (seated, crouched, holding). A task declares the layers
it needs; starting it releases every held layer it does not need, and
reports which, so the body can stand up or put things down first.

#### Type Parameters

| Type Parameter |
| ------ |
| <a id="type-parameter-l"></a> `L` *extends* `string` |

#### Constructors

##### Constructor

```ts
new LayerGate<L>(): LayerGate<L>;
```

###### Returns

[`LayerGate`](#layergate)\<`L`\>

#### Accessors

##### currentTask

###### Get Signature

```ts
get currentTask(): string | null;
```

###### Returns

`string` \| `null`

##### layers

###### Get Signature

```ts
get layers(): L[];
```

###### Returns

`L`[]

#### Methods

##### hold()

```ts
hold(layer): void;
```

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `layer` | `L` |

###### Returns

`void`

##### holding()

```ts
holding(layer): boolean;
```

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `layer` | `L` |

###### Returns

`boolean`

##### missing()

```ts
missing(): L[];
```

Layers the current task needs and does not hold yet.

###### Returns

`L`[]

##### release()

```ts
release(layer): void;
```

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `layer` | `L` |

###### Returns

`void`

##### startTask()

```ts
startTask(name, needs?): L[];
```

Starts a task; returns the layers released, in the order they were held.

###### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `name` | `string` | `undefined` |
| `needs?` | readonly `L`[] | `[]` |

###### Returns

`L`[]

***

### MemoryStream

Memories ranked by recency, importance and relevance (Park et al. 2023).

#### Type Parameters

| Type Parameter | Default type |
| ------ | ------ |
| <a id="type-parameter-t-1"></a> `T` | `undefined` |

#### Constructors

##### Constructor

```ts
new MemoryStream<T>(o?): MemoryStream<T>;
```

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `o?` | \{ `capacity?`: `number`; `decay?`: `number`; \} |
| `o.capacity?` | `number` |
| `o.decay?` | `number` |

###### Returns

[`MemoryStream`](#memorystream)\<`T`\>

#### Properties

| Property | Modifier | Type |
| ------ | ------ | ------ |
| <a id="property-capacity"></a> `capacity` | `readonly` | `number` |
| <a id="property-inner-3"></a> `inner` | `readonly` | `MemoryStream` |

#### Accessors

##### length

###### Get Signature

```ts
get length(): number;
```

###### Returns

`number`

##### pendingImportance

###### Get Signature

```ts
get pendingImportance(): number;
```

Importance summed since the last reflection; set it to 0 when the host reflects on its own schedule.

###### Returns

`number`

###### Set Signature

```ts
set pendingImportance(v): void;
```

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `v` | `number` |

###### Returns

`void`

#### Methods

##### add()

```ts
add(
   text, 
   importance, 
   hour, 
   data?
): void;
```

Adds a memory at the front; the oldest past `capacity` is dropped. `data` rides along (a time, an event id).

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `text` | `string` |
| `importance` | `number` |
| `hour` | `number` |
| `data?` | `T` |

###### Returns

`void`

##### clear()

```ts
clear(): void;
```

Forgets every memory; the importance sum stays.

###### Returns

`void`

##### free()

```ts
free(): void;
```

Frees the wasm memory now, before the garbage collector would; the object is unusable after.

###### Returns

`void`

##### items()

```ts
items(): MemoryItem<T>[];
```

Every memory, newest first.

###### Returns

[`MemoryItem`](#memoryitem)\<`T`\>[]

##### rank()

```ts
rank(
   hour, 
   cues, 
   k?
): object[];
```

The best `k` (default all) with their scores and places in `items()`, highest score first; ties keep the newer.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `hour` | `number` |
| `cues` | `string`[] |
| `k?` | `number` |

###### Returns

`object`[]

##### remove()

```ts
remove(index): boolean;
```

Forgets the memory at `index` in `items()`; false when there is none.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `index` | `number` |

###### Returns

`boolean`

##### retrieve()

```ts
retrieve(
   hour, 
   cues, 
   k
): string[];
```

Texts of the best `k`, highest score first; ties keep the newer.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `hour` | `number` |
| `cues` | `string`[] |
| `k` | `number` |

###### Returns

`string`[]

##### shouldReflect()

```ts
shouldReflect(budget): boolean;
```

True once summed importance reaches the budget; resets the sum.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `budget` | `number` |

###### Returns

`boolean`

***

### Sleep

Sleep pressure, body clock and the stage machine of one sleep.

#### Constructors

##### Constructor

```ts
new Sleep(o): Sleep;
```

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `o` | `object` & [`SleepConfig`](#sleepconfig) |

###### Returns

[`Sleep`](#sleep)

#### Properties

| Property | Modifier | Type |
| ------ | ------ | ------ |
| <a id="property-inner-4"></a> `inner` | `readonly` | `Sleep` |

#### Accessors

##### pressure

###### Get Signature

```ts
get pressure(): number;
```

###### Returns

`number`

###### Set Signature

```ts
set pressure(p): void;
```

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `p` | `number` |

###### Returns

`void`

##### stage

###### Get Signature

```ts
get stage(): SleepStage;
```

###### Returns

[`SleepStage`](#sleepstage-1)

##### stageT

###### Get Signature

```ts
get stageT(): number;
```

Game minutes spent in the current stage.

###### Returns

`number`

#### Methods

##### configure()

```ts
configure(o): void;
```

Replaces the config: every field not given goes back to its default.

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `o` | [`SleepConfig`](#sleepconfig) |

###### Returns

`void`

##### fatigue()

```ts
fatigue(hour, running?): number;
```

###### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `hour` | `number` | `undefined` |
| `running?` | `boolean` | `false` |

###### Returns

`number`

##### free()

```ts
free(): void;
```

Frees the wasm memory now, before the garbage collector would; the object is unusable after.

###### Returns

`void`

##### hypnogram()

```ts
hypnogram(): SleepStage[];
```

###### Returns

[`SleepStage`](#sleepstage-1)[]

##### lieDown()

```ts
lieDown(negative?): void;
```

###### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `negative?` | `boolean` | `false` |

###### Returns

`void`

##### lieDownWith()

```ts
lieDownWith(rng, negative?): void;
```

lieDown drawing from `rng` instead of the stream seeded at construction.

###### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `rng` | [`Rng`](#rng) | `undefined` |
| `negative?` | `boolean` | `false` |

###### Returns

`void`

##### pressureStep()

```ts
pressureStep(gameHours, activity?): void;
```

###### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `gameHours` | `number` | `undefined` |
| `activity?` | `number` | `1` |

###### Returns

`void`

##### sample()

```ts
sample(): void;
```

###### Returns

`void`

##### sleepiness()

```ts
sleepiness(hour): number;
```

###### Parameters

| Parameter | Type |
| ------ | ------ |
| `hour` | `number` |

###### Returns

`number`

##### step()

```ts
step(
   gameMinutes, 
   hour, 
   negative?
): boolean;
```

Returns true when the sleep ended on its own.

###### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `gameMinutes` | `number` | `undefined` |
| `hour` | `number` | `undefined` |
| `negative?` | `boolean` | `false` |

###### Returns

`boolean`

##### stepWith()

```ts
stepWith(
   rng, 
   gameMinutes, 
   clock, 
   negative?
): boolean;
```

step drawing from `rng` instead of its own stream, with the body clock
value (0 to 1) given in place of the hour: a host that shares one random
stream across its systems keeps its draw order. Returns true when the
sleep ended on its own.

###### Parameters

| Parameter | Type | Default value |
| ------ | ------ | ------ |
| `rng` | [`Rng`](#rng) | `undefined` |
| `gameMinutes` | `number` | `undefined` |
| `clock` | `number` | `undefined` |
| `negative?` | `boolean` | `false` |

###### Returns

`boolean`

##### wakeThreshold()

```ts
wakeThreshold(): number;
```

###### Returns

`number`

##### wakeUp()

```ts
wakeUp(): void;
```

###### Returns

`void`

## Interfaces

### ChooserOptions

Options of a `Chooser`: the injected rng, the option names, and the softmax, commitment and latency settings.

#### Type Parameters

| Type Parameter |
| ------ |
| <a id="type-parameter-b-2"></a> `B` *extends* `string` |

#### Properties

| Property | Type | Description |
| ------ | ------ | ------ |
| <a id="property-commitment"></a> `commitment?` | `number` | bonus on the current act while not done (default 0.12) |
| <a id="property-dwellmu"></a> `dwellMu?` | `number` | how long an act is held before it looks again: ex-Gaussian mean, seconds (default 5) |
| <a id="property-dwelltau"></a> `dwellTau?` | `number` | the dwell's long tail, seconds (default 7) |
| <a id="property-noise"></a> `noise?` | `boolean` | false removes latencies and draws a fixed dwell (the canned path) |
| <a id="property-options-1"></a> `options` | readonly `B`[] | the acts it chooses between |
| <a id="property-reactmargin"></a> `reactMargin?` | `number` | a reactive switch needs a score this much above the current act's (default 0.05) |
| <a id="property-reactmu"></a> `reactMu?` | `number` | reaction latency to a better option: ex-Gaussian mean, seconds (default 0.3) |
| <a id="property-reactscale"></a> `reactScale?` | `number` | a factor on the latency mean, for a personality's reactivity (default 1) |
| <a id="property-reacttau"></a> `reactTau?` | `number` | the latency's tail, seconds (default 0.3) |
| <a id="property-rng"></a> `rng` | [`Rng`](#rng) | the random source; seededRng(n) gives the same run every time |
| <a id="property-sample"></a> `sample?` | `boolean` | false gives argmax with hysteresis (the canned path) |
| <a id="property-start"></a> `start?` | `B` | the act it starts in (default the first) |
| <a id="property-temperature"></a> `temperature?` | `number` | softmax temperature (default 0.06) |

***

### Decision

The result of one `Chooser.update`: the current act, any pending switch, the reason and a why sentence.

#### Type Parameters

| Type Parameter | Default type |
| ------ | ------ |
| <a id="type-parameter-b-3"></a> `B` *extends* `string` | `string` |

#### Properties

| Property | Type | Description |
| ------ | ------ | ------ |
| <a id="property-best"></a> `best` | `B` | - |
| <a id="property-bestutility"></a> `bestUtility` | `number` | - |
| <a id="property-current"></a> `current` | `B` | - |
| <a id="property-id"></a> `id` | `B` | the option the reason is about |
| <a id="property-pending"></a> `pending` | \| \{ `at`: `number`; `id`: `B`; `latency`: `number`; \} \| `null` | - |
| <a id="property-probability"></a> `probability` | `number` | sampling probability of `id` when a sample was drawn, else NaN |
| <a id="property-reason"></a> `reason` | [`Reason`](#reason) | - |
| <a id="property-switched"></a> `switched` | `boolean` | - |
| <a id="property-utilities"></a> `utilities` | `Record`\<`B`, `number`\> | every option's utility at this update, for logging |
| <a id="property-utility"></a> `utility` | `number` | - |
| <a id="property-why"></a> `why` | `string` | - |

***

### LearnerCredit

What a reward credited: the cue (null for an offered trick), the act, its value after and before, the eligibility weight and the act's age in seconds.

#### Type Parameters

| Type Parameter |
| ------ |
| <a id="type-parameter-a-1"></a> `A` *extends* `string` |

#### Properties

| Property | Type |
| ------ | ------ |
| <a id="property-action"></a> `action` | `A` |
| <a id="property-age"></a> `age` | `number` |
| <a id="property-before"></a> `before` | `number` |
| <a id="property-credit"></a> `credit` | `number` |
| <a id="property-cue"></a> `cue` | `string` \| `null` |
| <a id="property-value"></a> `value` | `number` |

***

### LearnerOptions

Options of a `CueLearner`: the injected rng, the action names, learning rates and the non compliance settings.

#### Type Parameters

| Type Parameter |
| ------ |
| <a id="type-parameter-a-2"></a> `A` *extends* `string` |

#### Properties

| Property | Type | Description |
| ------ | ------ | ------ |
| <a id="property-actions-1"></a> `actions` | readonly `A`[] | the acts a cue can call |
| <a id="property-alpha"></a> `alpha?` | `number` | learning rate (default 0.35) |
| <a id="property-cuemu"></a> `cueMu?` | `number` | latency from cue to act: ex-Gaussian mean, seconds (default 0.45) |
| <a id="property-cuetau"></a> `cueTau?` | `number` | the latency's tail, seconds (default 0.45) |
| <a id="property-ignore"></a> `ignore?` | `number` | base non compliance (default 0.25) |
| <a id="property-inhibitiondecay"></a> `inhibitionDecay?` | `number` | inhibition decay per minute (default 0.06) |
| <a id="property-noise-1"></a> `noise?` | `boolean` | false removes non compliance and latency (the canned path) |
| <a id="property-offerrate"></a> `offerRate?` | `number` | how fast rewarded acts get offered unasked (default 0.5) |
| <a id="property-refusals"></a> `refusals?` | `boolean` | false: never ignores a cue, the latency stays (default true) |
| <a id="property-rng-1"></a> `rng` | [`Rng`](#rng) | the random source; seededRng(n) gives the same run every time |
| <a id="property-theta"></a> `theta?` | `number` | associability rate: how fast attention to a cue follows its surprise (default 0.3) |
| <a id="property-traceseconds"></a> `traceSeconds?` | `number` | eligibility trace time constant: how long after a cue a reward still credits it, seconds (default 1.2) |

***

### LearnerState

The versioned learner state that `CueLearner.toJSON` writes and `CueLearner.load` reads.

#### Type Parameters

| Type Parameter |
| ------ |
| <a id="type-parameter-a-3"></a> `A` *extends* `string` |

#### Properties

| Property | Type |
| ------ | ------ |
| <a id="property-cues"></a> `cues` | `Record`\<`string`, \{ `associability`: `number`; `n`: `Record`\<`A`, `number`\>; `w`: `Record`\<`A`, `number`\>; \}\> |
| <a id="property-offer"></a> `offer` | `Record`\<`A`, `number`\> |
| <a id="property-ver"></a> `ver` | `1` |

***

### MemoryItem

One memory, newest first in `items()`, with whatever the host stored beside it.

#### Type Parameters

| Type Parameter |
| ------ |
| <a id="type-parameter-t-2"></a> `T` |

#### Properties

| Property | Type | Description |
| ------ | ------ | ------ |
| <a id="property-data"></a> `data` | `T` | - |
| <a id="property-hour"></a> `hour` | `number` | game hours since the start |
| <a id="property-importance"></a> `importance` | `number` | - |
| <a id="property-text"></a> `text` | `string` | - |

***

### Option

One option with its utility, for callers that keep options as a list.

#### Type Parameters

| Type Parameter | Default type |
| ------ | ------ |
| <a id="type-parameter-b-4"></a> `B` *extends* `string` | `string` |

#### Properties

| Property | Type | Description |
| ------ | ------ | ------ |
| <a id="property-id-1"></a> `id` | `B` | - |
| <a id="property-reactive"></a> `reactive?` | `boolean` | cannot wait for the dwell: switches after a short latency |
| <a id="property-utility-1"></a> `utility` | `number` | - |

***

### ScheduleOptions

Options of an `InferenceScheduler`.

#### Properties

| Property | Type | Description |
| ------ | ------ | ------ |
| <a id="property-framebudgetms"></a> `frameBudgetMs?` | `number` | skip while the smoothed frame time is above this (ms) |
| <a id="property-idleonly"></a> `idleOnly?` | `boolean` | only start while the caller says the agent is idle |
| <a id="property-mininterval"></a> `minInterval` | `number` | seconds between the starts of two calls (the dog simulator uses 25) |
| <a id="property-smoothing"></a> `smoothing?` | `number` | smoothing of the frame time, 0 to 1 per frame (default 0.1) |

***

### SettleCheck

The input of `settled`: the remaining error, the current rate and the elapsed time of a step.

#### Properties

| Property | Type | Description |
| ------ | ------ | ------ |
| <a id="property-elapsed"></a> `elapsed` | `number` | seconds since the step began |
| <a id="property-error"></a> `error` | `number` | remaining error, for a turn the heading error in rad |
| <a id="property-maxerror"></a> `maxError?` | `number` | largest error that counts as settled (default 0.12 rad) |
| <a id="property-maxrate"></a> `maxRate?` | `number` | largest rate that counts as settled (default 0.4 rad/s) |
| <a id="property-rate"></a> `rate` | `number` | current rate, for a turn the angular speed in rad/s |
| <a id="property-timeout"></a> `timeout?` | `number` | give up after this many seconds (default 3) |

***

### SleepConfig

The tunable lengths and rates of the sleep machine; a missing field keeps the default.

#### Properties

| Property | Type |
| ------ | ------ |
| <a id="property-down"></a> `down?` | `number` |
| <a id="property-enough"></a> `enough?` | `number` |
| <a id="property-nrem"></a> `nrem?` | `number` |
| <a id="property-rem"></a> `rem?` | `number` |
| <a id="property-up"></a> `up?` | `number` |
| <a id="property-wake"></a> `wake?` | `number` |

## Type Aliases

### ChooserConfig

```ts
type ChooserConfig = Omit<ChooserOptions<string>, "rng" | "options" | "start">;
```

The settings `Chooser.configure` replaces: the options without the stream and the option list.

***

### CueResponse

```ts
type CueResponse<A> = 
  | {
  kind: "ignored";
  latency: number;
}
  | {
  kind: "none";
  latency: number;
}
  | {
  action: A;
  kind: "act";
  latency: number;
  offered: boolean;
};
```

What a `CueLearner` did on a cue: ignored it, did nothing it knows, or did an act (offered or cued) after a latency.

#### Type Parameters

| Type Parameter |
| ------ |
| <a id="type-parameter-a-4"></a> `A` *extends* `string` |

***

### LearnerConfig

```ts
type LearnerConfig = Omit<LearnerOptions<string>, "rng" | "actions">;
```

The settings `CueLearner.configure` replaces: the options without the stream and the action list.

***

### Reason

```ts
type Reason = "hold" | "top" | "sampled" | "reactive" | "forced" | "argmax" | "fired";
```

Why a decision went the way it did: held the current act, took the top score, sampled, switched reactively, forced, argmax, or a pending switch fired.

***

### Rng

```ts
type Rng = () => number;
```

Uniform numbers in [0, 1). The family contract: injected, never Math.random.

#### Returns

`number`

***

### ScheduleState

```ts
type ScheduleState = 
  | "busy"
  | "cooling down"
  | "waiting for idle"
  | "over frame budget"
  | "ready";
```

Why a call may not start now, or ready.

***

### SleepStage

```ts
type SleepStage = "awake" | "onset" | "nrem" | "rem" | "wake";
```

The stage of the sleep machine.

***

### WasmSource

```ts
type WasmSource = 
  | URL
  | string
  | Response
  | ArrayBuffer
  | ArrayBufferView
  | WebAssembly.Module;
```

Where the wasm comes from: a URL or Response to fetch, bytes, or a compiled module.

## Functions

### bodyClock()

```ts
function bodyClock(hour): number;
```

Sleepiness from the body clock at an hour 0 to 24 (peaks of activity near 7 and 19).

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `hour` | `number` |

#### Returns

`number`

***

### bodyClockJs()

```ts
function bodyClockJs(hour): number;
```

Sleepiness from the body clock at an hour 0 to 24, with Math.exp (see the wasm `bodyClock`).

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `hour` | `number` |

#### Returns

`number`

***

### goldenTrace()

```ts
function goldenTrace(seed): Float64Array;
```

A fixed trace of 175 core values for one seed, used to check that two builds of the core agree bit for bit.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `seed` | `number` |

#### Returns

`Float64Array`

***

### load()

```ts
function load(source?): Promise<void>;
```

Loads the wasm core once; call and await it before any class. Pass a URL, a Response, bytes or a compiled module, or nothing to decode the inlined copy.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `source?` | [`WasmSource`](#wasmsource) |

#### Returns

`Promise`\<`void`\>

***

### loadSync()

```ts
function loadSync(source): void;
```

Loads the wasm core synchronously from bytes or a compiled module.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `source` | `ArrayBuffer` \| `Module` \| `ArrayBufferView`\<`ArrayBufferLike`\> |

#### Returns

`void`

***

### seededRng()

```ts
function seededRng(seed): Rng;
```

Mulberry32, the same stream as the Rust `Mulberry32`.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `seed` | `number` |

#### Returns

[`Rng`](#rng)

***

### seedFrom()

```ts
function seedFrom(rng): number;
```

A 32 bit seed for a wasm stream, drawn from an injected `Rng`.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `rng` | [`Rng`](#rng) |

#### Returns

`number`

***

### settled()

```ts
function settled(c): object;
```

Checks the real condition with a timeout, in place of a flag.

#### Parameters

| Parameter | Type |
| ------ | ------ |
| `c` | [`SettleCheck`](#settlecheck) |

#### Returns

`object`

| Name | Type |
| ------ | ------ |
| `done` | `boolean` |
| `timedOut` | `boolean` |
