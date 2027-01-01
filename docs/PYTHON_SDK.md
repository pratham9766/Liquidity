# Python strategy SDK

The future isolated runner uses Bar, Signal and Strategy from app.strategy_sdk. A source snapshot must declare a Strategy class with an on_bar method.

```python
from app.strategy_sdk import Bar, Signal

class Strategy:
    def on_bar(self, bar: Bar) -> Signal:
        return Signal.HOLD
```

The API parses source with ast to check basic structure. Parsing is not a security sandbox. Source is never imported or executed by the API or the normal worker. Submitting a Python backtest returns 503.

The PythonSandbox interface and SandboxPolicy define the execution boundary. A future runner must use disposable containers with network disabled, a read-only root filesystem, no application secrets, unprivileged users, restricted mounts and enforced CPU, RAM, timeout and output limits. Only an approved dependency image may be used. The runner must clean up after failure and produce validated standardized signals and logs. The interface remains disabled until isolation and escape-resistance tests pass.
