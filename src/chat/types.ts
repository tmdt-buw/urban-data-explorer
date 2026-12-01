import type {Generated} from "../explorer/localImport";
export type WebSource = {url:string;publisher:string;license:string;metadata:string};
export type WebLayerImport = {id:string;source:WebSource;generated:Generated};
export type ChatLayer = {id:string;label:string;theme:string;metrics:{key:string;label:string}[];show:boolean;metric?:string;color?:string;visibility?:number};
export type LayerChange = {id:string;show:boolean;metric?:string;color?:string;visibility?:number};
export type ChatModel = {id:string;label:string;default:boolean;efforts:string[];effort:string};
export type Account = {connected:boolean;models:ChatModel[];loginFailed?:boolean;challenge?:{url:string;code:string}};
export type ActivityKind = "thinking"|"update"|"web"|"layers"|"style"|"dataSearch"|"inspect"|"transform";
export type ActivityStep = {id:string;kind:ActivityKind;status:"running"|"done"|"failed";notes:string[]};
export type Turn = {id:string;phase:"running"|"saving"|"done"|"error";text:string;actions:LayerChange[];imports?:WebLayerImport[];startedAt?:number;steps?:ActivityStep[]};

