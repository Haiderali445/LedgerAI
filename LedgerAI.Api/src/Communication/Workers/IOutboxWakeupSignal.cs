using System.Threading.Channels;

namespace LedgerAI.Api.Communication.Workers;

public interface IOutboxWakeupSignal
{
    void Signal();
    Task WaitAsync(TimeSpan timeout, CancellationToken cancellationToken);
}

public sealed class OutboxWakeupSignal : IOutboxWakeupSignal
{
    private readonly Channel<bool> _channel = Channel.CreateBounded<bool>(
        new BoundedChannelOptions(1)
        {
            FullMode = BoundedChannelFullMode.DropWrite,
            SingleReader = true,
            SingleWriter = false
        });

    public void Signal()
    {
        _channel.Writer.TryWrite(true);
    }

    public async Task WaitAsync(TimeSpan timeout, CancellationToken cancellationToken)
    {
        using var timeoutCts = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        timeoutCts.CancelAfter(timeout);

        try
        {
            while (await _channel.Reader.WaitToReadAsync(timeoutCts.Token))
            {
                if (_channel.Reader.TryRead(out _))
                    return;
            }
        }
        catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
        {
            // Normal 60-second fallback timeout elapsed.
        }
    }
}
