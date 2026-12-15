import * as React from "react";
import { CostMeter, type CostMeterProps } from "./meter-utils/cost-meter";
import { MemoryMeter, type MemoryMeterProps } from "./meter-utils/memory-meter";

export interface MeterProps extends CostMeterProps, MemoryMeterProps {}

export function Meter(props: MeterProps): React.ReactElement {
  return props.segments
    ? React.createElement(MemoryMeter, props)
    : React.createElement(CostMeter, props);
}

export default Meter;
